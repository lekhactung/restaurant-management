import nextEnv from "@next/env";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { branches } from "../data/company.ts";
import { hashAdminPassword } from "../lib/admin-password.ts";

if (process.argv.includes("--help")) {
  console.log("npm run admin:create — tạo admin chi nhánh; npm run admin:create-master — tạo master admin đọc/ghi cả hai chi nhánh. Mật khẩu được nhập ẩn.");
  process.exit(0);
}
if (!process.stdin.isTTY || !process.stdout.isTTY) {
  throw new Error("Chạy lệnh trong terminal tương tác; không truyền mật khẩu qua tham số hoặc pipe.");
}
nextEnv.loadEnvConfig(process.cwd(), true, { info() {}, error() {} });
const projectUrl = process.env.SUPABASE_URL?.trim();
const secretKey = process.env.SUPABASE_SECRET_KEY?.trim();
if (!projectUrl || !secretKey?.startsWith("sb_secret_")) throw new Error("Cần SUPABASE_URL và SUPABASE_SECRET_KEY trong .env.local.");
const url = new URL("/rest/v1/admins", projectUrl);
if (url.protocol !== "https:") throw new Error("SUPABASE_URL phải dùng HTTPS.");

let hidden = false;
const output = new Writable({
  write(chunk, encoding, done) {
    if (!hidden) process.stdout.write(chunk, encoding);
    done();
  },
});
const terminal = createInterface({ input: process.stdin, output, terminal: true });
async function secretPrompt(prompt) {
  process.stdout.write(prompt);
  hidden = true;
  try { return await terminal.question(""); }
  finally { hidden = false; process.stdout.write("\n"); }
}

try {
  const isMaster = process.argv.includes("--master");
  const username = (await terminal.question("Tên đăng nhập mới: ")).trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._@-]{1,63}$/.test(username)) throw new Error("Username cần 2–64 ký tự: chữ thường, số, dấu chấm, _, @ hoặc -.");
  let branch = branches[0];
  if (!isMaster) {
    branches.forEach((branch, index) => console.log(`${index + 1}. ${branch.name}`));
    const choice = Number(await terminal.question("Chọn chi nhánh: "));
    branch = Number.isInteger(choice) ? branches[choice - 1] : null;
  }
  if (!branch) throw new Error("Chi nhánh không hợp lệ.");
  const password = await secretPrompt("Mật khẩu mới (24–128 ký tự, không hiển thị): ");
  const confirmation = await secretPrompt("Nhập lại mật khẩu: ");
  if (password !== confirmation) throw new Error("Hai mật khẩu không khớp.");
  const password_hash = await hashAdminPassword(password);
  const response = await fetch(url, {
    method: "POST",
    headers: { apikey: secretKey, "Content-Type": "application/json", Prefer: "return=minimal" },
    body: JSON.stringify({ username, password_hash, branch_id: branch.id, is_master: isMaster }),
    signal: AbortSignal.timeout(15_000),
  });
  await response.body?.cancel();
  if (response.status === 409) throw new Error("Username đã tồn tại; không ghi đè tài khoản cũ.");
  if (!response.ok) throw new Error(`Không tạo được tài khoản (HTTP ${response.status}). Kiểm tra migration và key Supabase.`);
  console.log(`Đã tạo ${isMaster ? "master admin đọc/ghi cả hai chi nhánh" : `tài khoản cho chi nhánh ${branch.name}`}. Mật khẩu chỉ được lưu dưới dạng hash trong DB.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  terminal.close();
}
