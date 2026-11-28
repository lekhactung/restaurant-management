import { ragMenuItems, type RagMenuItem } from "./rag-menu";

// Prices and names visually checked against Tân Bình Menu.pdf, pages 2 and 6–14.
// The owner confirmed matching dishes share ingredients, but quantities differ.
type MenuRow = {
  name: string; price: number; page: number; group: string;
  variant?: string; unit?: string; ingredientRef?: string; aliases?: string[]; note?: string;
};
const rows: MenuRow[] = [
  { name: "Lẩu mì cay", variant: "Ba chỉ bò", aliases: ["lẩu mì cay bò", "mì cay bò"], price: 89000, page: 6, group: "Lẩu mì cay" },
  { name: "Lẩu mì cay", variant: "Hải sản", aliases: ["mì cay hải sản"], price: 99000, page: 6, group: "Lẩu mì cay" },
  { name: "Lẩu mì cay", variant: "Thập cẩm", aliases: ["mì cay thập cẩm"], price: 99000, page: 6, group: "Lẩu mì cay" },
  { name: "Lẩu truyền thống", price: 89000, page: 7, group: "Lẩu thanh đạm", ingredientRef: "MON-003" },
  { name: "Lẩu Sacha", price: 89000, page: 7, group: "Lẩu thanh đạm", ingredientRef: "MON-005" },
  { name: "Lẩu thảo dược", price: 99000, page: 7, group: "Lẩu thanh đạm", ingredientRef: "MON-004" },
  { name: "Lẩu cay Tứ Xuyên", price: 119000, page: 8, group: "Lẩu hít hà", ingredientRef: "MON-007" },
  { name: "Lẩu Laksa thơm nồng", price: 129000, page: 8, group: "Lẩu hít hà", ingredientRef: "MON-008" },
  { name: "Lẩu kim chi", price: 99000, page: 8, group: "Lẩu hít hà", ingredientRef: "MON-016" },
  { name: "Lẩu sữa cay", price: 129000, page: 9, group: "Lẩu béo ngậy", ingredientRef: "MON-013" },
  { name: "Lẩu sữa thơm", price: 109000, page: 9, group: "Lẩu béo ngậy", ingredientRef: "MON-014" },
  { name: "Lẩu sữa phô mai", price: 129000, page: 9, group: "Lẩu béo ngậy", ingredientRef: "MON-012" },
  { name: "Lẩu Thái chua cay", price: 129000, page: 10, group: "Lẩu đậm đà", ingredientRef: "MON-009" },
  { name: "Lẩu cà chua", price: 109000, page: 10, group: "Lẩu đậm đà", ingredientRef: "MON-017" },
  { name: "Lẩu hải sản", price: 129000, page: 10, group: "Lẩu đậm đà", ingredientRef: "MON-019" },
  ...["Rau muống", "Cải thìa", "Cải thảo", "Bắp Mỹ", "Nấm bào ngư", "Nấm đùi gà", "Nấm bạch tuyết", "Nấm kim châm"]
    .map(name => ({ name, price: 15000, page: 11, group: "Rau và nấm" })),
  ...["Đậu hũ ky cuộn", "Đậu hũ ky", "Kim chi", "Thanh cua", "Xúc xích", "Cá viên phô mai", "Cá viên trứng muối", "Cá viên thịt nấm", "Mực viên", "Bò viên", "Tôm viên", "Bánh bao trứng cá", "Đậu hũ phô mai", "Bánh bao nhím cam"]
    .map(name => ({ name, price: 25000, page: 12, group: "Viên thả lẩu" })),
  { name: "Huyết vịt om", price: 30000, page: 12, group: "Viên thả lẩu" },
  ...["Ba chỉ bò", "Ba chỉ heo", "Mực", "Tôm", "Cá basa", "Nghêu", "Bạch tuộc", "Vây cá hồi"]
    .map(name => ({ name, price: 35000, page: 13, group: "Thịt và hải sản" })),
  { name: "Trứng gà sống", aliases: ["trứng gà"], price: 5000, unit: "cái", page: 14, group: "Món chính" },
  { name: "Miến đậu xanh", price: 10000, page: 14, group: "Món chính", note: "Menu ghi giá 10k/c." },
  { name: "Mì gói", price: 5000, page: 14, group: "Món chính", note: "Chỉ bán mang về; menu ghi giá 5k/c." },
  { name: "Bún", price: 5000, page: 14, group: "Món chính", note: "Chỉ bán mang về theo menu." },
  { name: "Đổi ba chỉ bò", price: 15000, page: 2, group: "Phụ thu lựa chọn trong lẩu" },
  { name: "Đổi cá basa", price: 15000, page: 2, group: "Phụ thu lựa chọn trong lẩu" },
  { name: "Thêm lát thịt", price: 25000, page: 2, group: "Phụ thu lựa chọn trong lẩu" },
];

export const ragTanBinhMenuItems: RagMenuItem[] = rows.map((row, index) => {
  const reference = row.ingredientRef ? ragMenuItems.find(item => item.id === row.ingredientRef) : undefined;
  return {
    id: `TB-${String(index + 1).padStart(3, "0")}`, name: row.name, variant: row.variant ?? null,
    group: row.group, priceVnd: row.price,
    unit: row.unit ?? (row.name.startsWith("Lẩu") ? "lẩu" : row.group === "Phụ thu lựa chọn trong lẩu" ? "lựa chọn" : "phần"),
    ingredients: reference?.ingredients ?? null, branchIds: ["tan-binh"], aliases: row.aliases, note: row.note,
    quantityNote: "Định lượng Tân Bình khác Quận 7/Bình Tân; chưa có số gram, số lát hoặc số lượng từng nguyên liệu được xác nhận.",
    source: `Menu Tân Bình · PDF trang ${row.page}${reference ? `; nguyên liệu ${reference.id} theo xác nhận của chủ nhà hàng, định lượng khác` : ""}`,
  };
});
