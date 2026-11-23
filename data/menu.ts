export const menuPages = [
  "Bìa thực đơn",
  "Hướng dẫn gọi món",
  "Chương trình thành viên",
  "Combo Song Vũ",
  "Combo Thịnh Yến",
  "Lẩu thanh đạm",
  "Lẩu hít hà",
  "Lẩu béo ngậy",
  "Lẩu đậm đà",
  "Lẩu hải sản",
  "Lẩu thanh vị",
  "Sủi cảo",
  "Rau và nấm",
  "Viên thả lẩu",
  "Thịt và hải sản",
  "Món chính",
  "Bàn lẩu Liu Shan Men",
];

export function menuImage(page: number, branchId?: string) {
  return `/menu/${branchId === "tan-binh" ? "tan-binh/" : ""}${String(page).padStart(2, "0")}.webp`;
}

// Page order matches the supplied Tân Bình Menu.pdf, including its back cover.
export const tanBinhMenuPages = [
  "Bìa thực đơn",
  "Hướng dẫn gọi món",
  "Chương trình thành viên",
  "Ưu đãi đánh giá",
  "Ưu đãi đặt bàn",
  "Lẩu mì cay",
  "Lẩu thanh đạm",
  "Lẩu hít hà",
  "Lẩu béo ngậy",
  "Lẩu đậm đà",
  "Rau và nấm",
  "Viên thả lẩu",
  "Thịt và hải sản",
  "Món chính",
  "Bàn lẩu Liu Shan Men",
  "Bìa sau",
] as const;
