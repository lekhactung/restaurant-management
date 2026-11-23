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

export function menuImage(page: number) {
  return `/menu/${String(page).padStart(2, "0")}.webp`;
}

// Sample Tân Bình menu and prices in VND; edit these directly when the menu is finalized.
export const tanBinhMenu = [
  {
    name: "Lẩu một người",
    items: [
      { name: "Lẩu nấm thanh vị", description: "Nước dùng nấm, đậu hũ, rau theo mùa và mì.", price: 99000 },
      { name: "Lẩu cay Tứ Xuyên", description: "Vị cay thơm, thịt heo, viên thả lẩu, rau và mì.", price: 119000 },
      { name: "Lẩu Laksa", description: "Nước dùng béo nhẹ, thịt bò, rau, nấm và mì.", price: 119000 },
      { name: "Lẩu Thái chua cay", description: "Tôm, thịt bò, rau và nấm trong nước lẩu chua cay.", price: 149000 },
    ],
  },
  {
    name: "Combo tiết kiệm",
    items: [
      { name: "Combo Tân Bình · 2 người", description: "Hai phần lẩu tự chọn, một phần sủi cảo và hai ly trà tắc.", price: 279000 },
      { name: "Combo bạn bè · 3 người", description: "Ba phần lẩu tự chọn và một phần viên thả lẩu dùng chung.", price: 349000 },
    ],
  },
  {
    name: "Món gọi thêm",
    items: [
      { name: "Sủi cảo bắp", description: "10 cái, dùng hấp hoặc thả lẩu.", price: 59000 },
      { name: "Ba chỉ bò", description: "Một phần thịt bò thái lát.", price: 49000 },
      { name: "Viên thả lẩu", description: "Một phần viên tổng hợp.", price: 29000 },
      { name: "Rau và nấm", description: "Một phần rau, nấm theo mùa.", price: 19000 },
      { name: "Mì hoặc cơm", description: "Một phần dùng kèm lẩu.", price: 10000 },
    ],
  },
  {
    name: "Đồ uống",
    items: [
      { name: "Trà tắc", description: "Một ly trà tắc mát lạnh.", price: 15000 },
      { name: "Trà đào", description: "Một ly trà đào.", price: 19000 },
    ],
  },
] as const;
