export const menuBranch = { id: "binh-tan", name: "Bình Tân", address: "154-165 Trần Văn Giàu, Phường An Lạc, Thành Phố Hồ Chí Minh, Việt Nam", hotline: "0909090909", isPlaceholder: false } as const;

export const branches = [
  { id: "quan-7", name: "Quận 7", address: "1040 Nguyễn Văn Linh, Phường Tân Hưng, Thành Phố Hồ Chí Minh, Việt Nam", hotline: "0909090909", isPlaceholder: false },
  menuBranch,
  // Sample contact details; replace and clear isPlaceholder before announcing this location.
  { id: "tan-binh", name: "Tân Bình", address: "2A Bế Văn Đàn, Phường Tân Bình, TP. Hồ Chí Minh", hotline: "0900000000", isPlaceholder: false },
] as const;

export type Branch = (typeof branches)[number];
export type BranchId = Branch["id"];

export function getBranch(id: unknown) {
  return branches.find((branch) => branch.id === id);
}

export const bookingHours = { opens: 10, closes: 21 };

export const fanpages = [
  { name: "Quận 7 & Bình Tân", url: "https://www.facebook.com/profile.php?id=61573981147012" },
  { name: "Tân Bình", url: "https://www.facebook.com/profile.php?id=61590250928797" },
] as const;

export const zaloOaUrl = "https://zalo.me/0833276363";
