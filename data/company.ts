export const menuBranch = { id: "binh-tan", name: "Bình Tân", address: "154-165 Trần Văn Giàu, Phường An Lạc, TP. Hồ Chí Minh, Việt Nam", hotline: "0888376363", isPlaceholder: false } as const;

export const branches = [
  { id: "quan-7", name: "Quận 7", address: "1040 Nguyễn Văn Linh, Phường Tân Hưng, TP. Hồ Chí Minh, Việt Nam", hotline: "0833276363", isPlaceholder: false },
  menuBranch,
  { id: "tan-binh", name: "Tân Bình", address: "2A Bế Văn Đàn, Phường Tân Bình, TP. Hồ Chí Minh", hotline: "0886146363", isPlaceholder: false },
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

export const zaloOaUrl = "https://zalo.me/4146763359667490139";
