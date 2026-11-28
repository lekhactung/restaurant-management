// Imported public menu data from the owner's workbook. Scope: Quận 7 and Bình Tân only.
// Prices confirmed in owner answers 68/74; ingredients come only from Menu column I.
export type RagMenuItem = {
  id: string; name: string; variant: string | null; group: string;
  priceVnd: number | null; unit: string; ingredients: string | null; source: string;
  branchIds?: string[]; quantityNote?: string; note?: string; aliases?: string[];
};

// Search aliases only change how a known dish is found, never its recipe or price.
export const ragMenuAliases: Record<string, string[]> = {
  "Lẩu cay Tứ Xuyên": ["lẩu tứ xuyên", "tứ xuyên", "mala", "mala hotpot", "mala hot pot", "sichuan hotpot", "sichuan hot pot"],
  "Lẩu Laksa thơm nồng": ["lẩu laksa", "laksa"],
  "Lẩu cà ri thơm nồng": ["lẩu cà ri", "cà ri"],
  "Lẩu sữa phô mai": ["lẩu phô mai"],
  "Lẩu sữa bí ngô": ["lẩu bí ngô"],
  "Lẩu rượu dầu mè": ["lẩu dầu mè"],
  "Lẩu Sacha": ["lẩu sa cha", "sa cha", "sacha"],
  "Lẩu kim chi": ["lẩu kimchi"],
  "Lẩu Thái chua cay": ["lẩu thái"],
  "Lẩu Thái Liu Shan Men": ["lẩu thái"],
  "Combo Song Vũ": ["song vũ"],
  "Combo Thịnh Yến": ["thịnh yến"],
  "Bắp": ["bắp mỹ"],
  "Bắp Mỹ": ["bắp"],
};
export const ragMenuItems: RagMenuItem[] = [
  {
    "id": "MON-001",
    "name": "Combo Song Vũ",
    "variant": null,
    "group": "Combo",
    "priceVnd": 369000,
    "unit": "combo",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, nấm hương, bắp mỹ, nấm bạch tuyết, đậu hủ ky cuộn, thanh cua, bò viên, đậu hủ phô mai, tôm, mực, gù bò, bắp hoa bò",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G6,I6"
  },
  {
    "id": "MON-002",
    "name": "Combo Thịnh Yến",
    "variant": null,
    "group": "Combo",
    "priceVnd": 699000,
    "unit": "combo",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, nấm bào ngư, nấm đùi gà bắp mỹ, tần ô, cà chua, thanh cua, bò viên, đậu hủ phô mai, cá viên phô mai, tôm, mực, bào ngư, nghêu, gù bò, bắp hoa bò, ba chỉ bò, ba chỉ heo",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G7,I7"
  },
  {
    "id": "MON-003",
    "name": "Lẩu truyền thống",
    "variant": null,
    "group": "Lẩu thanh đạm",
    "priceVnd": 129000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G8,I8"
  },
  {
    "id": "MON-004",
    "name": "Lẩu thảo dược",
    "variant": null,
    "group": "Lẩu thanh đạm",
    "priceVnd": 159000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, táo đỏ, kỷ tử",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G9,I9"
  },
  {
    "id": "MON-005",
    "name": "Lẩu Sacha",
    "variant": null,
    "group": "Lẩu thanh đạm",
    "priceVnd": 129000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G10,I10"
  },
  {
    "id": "MON-006",
    "name": "Lẩu nấm",
    "variant": null,
    "group": "Lẩu thanh đạm",
    "priceVnd": 149000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, nấm bào ngư, nấm đùi gà",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G11,I11"
  },
  {
    "id": "MON-007",
    "name": "Lẩu cay Tứ Xuyên",
    "variant": null,
    "group": "Lẩu hít hà",
    "priceVnd": 159000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, huyết vịt om",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G12,I12"
  },
  {
    "id": "MON-008",
    "name": "Lẩu Laksa thơm nồng",
    "variant": null,
    "group": "Lẩu hít hà",
    "priceVnd": 159000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, tôm, hành tây",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G13,I13"
  },
  {
    "id": "MON-009",
    "name": "Lẩu Thái chua cay",
    "variant": null,
    "group": "Lẩu hít hà",
    "priceVnd": 199000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, tôm, cà chua, rau muống, nghêu, sả, ớt, riềng, lá chanh, ngò gai",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G14,I14"
  },
  {
    "id": "MON-010",
    "name": "Lẩu Thái Liu Shan Men",
    "variant": null,
    "group": "Lẩu hít hà",
    "priceVnd": 199000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, tôm",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G15,I15"
  },
  {
    "id": "MON-011",
    "name": "Lẩu sữa bí ngô",
    "variant": null,
    "group": "Lẩu béo ngậy",
    "priceVnd": 159000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, bí ngô",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G16,I16"
  },
  {
    "id": "MON-012",
    "name": "Lẩu sữa phô mai",
    "variant": null,
    "group": "Lẩu béo ngậy",
    "priceVnd": 179000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, phô mai lát",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G17,I17"
  },
  {
    "id": "MON-013",
    "name": "Lẩu sữa cay",
    "variant": null,
    "group": "Lẩu béo ngậy",
    "priceVnd": 189000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G18,I18"
  },
  {
    "id": "MON-014",
    "name": "Lẩu sữa thơm",
    "variant": null,
    "group": "Lẩu béo ngậy",
    "priceVnd": 169000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G19,I19"
  },
  {
    "id": "MON-015",
    "name": "Lẩu cà ri thơm nồng",
    "variant": null,
    "group": "Lẩu đậm đà",
    "priceVnd": 159000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G20,I20"
  },
  {
    "id": "MON-016",
    "name": "Lẩu kim chi",
    "variant": null,
    "group": "Lẩu đậm đà",
    "priceVnd": 149000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, kim chi",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G21,I21"
  },
  {
    "id": "MON-017",
    "name": "Lẩu cà chua",
    "variant": null,
    "group": "Lẩu đậm đà",
    "priceVnd": 149000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, cà chua",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G22,I22"
  },
  {
    "id": "MON-018",
    "name": "Lẩu rượu dầu mè",
    "variant": null,
    "group": "Lẩu đậm đà",
    "priceVnd": 169000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, rượu, gừng",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G23,I23"
  },
  {
    "id": "MON-019",
    "name": "Lẩu hải sản",
    "variant": null,
    "group": "Lẩu hải sản",
    "priceVnd": 169000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, tôm, cá , nghêu, sò điệp",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G24,I24"
  },
  {
    "id": "MON-020",
    "name": "Lẩu nghêu",
    "variant": null,
    "group": "Lẩu hải sản",
    "priceVnd": 199000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, nghêu",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G25,I25"
  },
  {
    "id": "MON-021",
    "name": "Lẩu thịt rau tươi",
    "variant": null,
    "group": "Lẩu thanh vị",
    "priceVnd": 159000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, thịt tự chọn, cà chua, bí ngô, khoai môn, tần ô, đậu hủ ky, nấm hương",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G26,I26"
  },
  {
    "id": "MON-022",
    "name": "Lẩu cá",
    "variant": "Cá basa",
    "group": "Lẩu hải sản",
    "priceVnd": 149000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, cá ba sa",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G27,I27"
  },
  {
    "id": "MON-023",
    "name": "Lẩu cá",
    "variant": "Cá diêu hồng",
    "group": "Lẩu hải sản",
    "priceVnd": 149000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ, topping thả lẩu, cá diêu hồng",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G28,I28"
  },
  {
    "id": "MON-024",
    "name": "Lẩu chay",
    "variant": "Truyền thống",
    "group": "Lẩu thanh vị",
    "priceVnd": 129000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ,, cà chua, bí ngô, khoai môn, tần ô, đậu hủ ky, nấm hương",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G29,I29"
  },
  {
    "id": "MON-025",
    "name": "Lẩu chay",
    "variant": "Sate chay",
    "group": "Lẩu thanh vị",
    "priceVnd": 129000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ,, cà chua, bí ngô, khoai môn, tần ô, đậu hủ ky, nấm hương",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G30,I30"
  },
  {
    "id": "MON-026",
    "name": "Lẩu chay",
    "variant": "Thái chay",
    "group": "Lẩu thanh vị",
    "priceVnd": 129000,
    "unit": "lẩu",
    "ingredients": "Bắp cải, cải thảo, cải thìa, nấm kim châm, bắp mỹ,, cà chua, bí ngô, khoai môn, tần ô, đậu hủ ky, nấm hương",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G31,I31"
  },
  {
    "id": "MON-027",
    "name": "Combo nấm",
    "variant": null,
    "group": "Rau kèm lẩu",
    "priceVnd": null,
    "unit": "phần",
    "ingredients": "Nấm kim châm, nấm bào ngư, nấm đùi gà, nấm hương",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G32,I32"
  },
  {
    "id": "MON-028",
    "name": "Combo rau",
    "variant": null,
    "group": "Rau kèm lẩu",
    "priceVnd": null,
    "unit": "phần",
    "ingredients": "Rau muống, cải thảo, tần ô, bắp",
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G33,I33"
  },
  {
    "id": "MON-029",
    "name": "Sủi cảo bắp",
    "variant": "10 cái",
    "group": "Sủi cảo",
    "priceVnd": 79000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G34,I34"
  },
  {
    "id": "MON-030",
    "name": "Sủi cảo bắp",
    "variant": "12 cái",
    "group": "Sủi cảo",
    "priceVnd": 89000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G35,I35"
  },
  {
    "id": "MON-031",
    "name": "Sủi cảo hẹ",
    "variant": "10 cái",
    "group": "Sủi cảo",
    "priceVnd": 79000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G36,I36"
  },
  {
    "id": "MON-032",
    "name": "Sủi cảo hẹ",
    "variant": "12 cái",
    "group": "Sủi cảo",
    "priceVnd": 89000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G37,I37"
  },
  {
    "id": "MON-033",
    "name": "Sủi cảo bắp cải",
    "variant": "10 cái",
    "group": "Sủi cảo",
    "priceVnd": 79000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G38,I38"
  },
  {
    "id": "MON-034",
    "name": "Sủi cảo bắp cải",
    "variant": "12 cái",
    "group": "Sủi cảo",
    "priceVnd": 89000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G39,I39"
  },
  {
    "id": "MON-035",
    "name": "Bí ngô",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G40,I40"
  },
  {
    "id": "MON-036",
    "name": "Khoai môn",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G41,I41"
  },
  {
    "id": "MON-037",
    "name": "Bắp",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G42,I42"
  },
  {
    "id": "MON-038",
    "name": "Cải thảo",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G43,I43"
  },
  {
    "id": "MON-039",
    "name": "Bắp cải",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G44,I44"
  },
  {
    "id": "MON-040",
    "name": "Cải thìa",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G45,I45"
  },
  {
    "id": "MON-041",
    "name": "Rau muống",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G46,I46"
  },
  {
    "id": "MON-042",
    "name": "Tần ô",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G47,I47"
  },
  {
    "id": "MON-043",
    "name": "Nấm kim châm",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G48,I48"
  },
  {
    "id": "MON-044",
    "name": "Nấm bào ngư",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G49,I49"
  },
  {
    "id": "MON-045",
    "name": "Nấm đùi gà",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G50,I50"
  },
  {
    "id": "MON-046",
    "name": "Nấm bạch tuyết",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G51,I51"
  },
  {
    "id": "MON-047",
    "name": "Nấm hương",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G52,I52"
  },
  {
    "id": "MON-048",
    "name": "Nấm mèo",
    "variant": null,
    "group": "Rau và nấm",
    "priceVnd": 30000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G53,I53"
  },
  {
    "id": "MON-049",
    "name": "Viên cua hoàng đế",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G54,I54"
  },
  {
    "id": "MON-050",
    "name": "Sandwich đậu hũ",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G55,I55"
  },
  {
    "id": "MON-051",
    "name": "Thanh cua",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G56,I56"
  },
  {
    "id": "MON-052",
    "name": "Huyết vịt om",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G57,I57"
  },
  {
    "id": "MON-053",
    "name": "Huyết nếp vịt",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G58,I58"
  },
  {
    "id": "MON-054",
    "name": "Kim chi",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G59,I59"
  },
  {
    "id": "MON-055",
    "name": "Phô mai",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G60,I60"
  },
  {
    "id": "MON-056",
    "name": "Xúc xích",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G61,I61"
  },
  {
    "id": "MON-057",
    "name": "Cá viên thịt nấm",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G62,I62"
  },
  {
    "id": "MON-058",
    "name": "Bánh bao trứng cá",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G63,I63"
  },
  {
    "id": "MON-059",
    "name": "Đậu hũ om",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G64,I64"
  },
  {
    "id": "MON-060",
    "name": "Đậu hũ ky",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G65,I65"
  },
  {
    "id": "MON-061",
    "name": "Đậu hũ ky cuộn",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G66,I66"
  },
  {
    "id": "MON-062",
    "name": "Đậu hũ phô mai",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G67,I67"
  },
  {
    "id": "MON-063",
    "name": "Bò viên",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G68,I68"
  },
  {
    "id": "MON-064",
    "name": "Cá viên",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G69,I69"
  },
  {
    "id": "MON-065",
    "name": "Mực viên",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G70,I70"
  },
  {
    "id": "MON-066",
    "name": "Heo viên nấm",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G71,I71"
  },
  {
    "id": "MON-067",
    "name": "Cá viên phô mai",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G72,I72"
  },
  {
    "id": "MON-068",
    "name": "Cá viên trứng muối",
    "variant": null,
    "group": "Viên thả lẩu",
    "priceVnd": 40000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G73,I73"
  },
  {
    "id": "MON-069",
    "name": "Ba chỉ heo",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G74,I74"
  },
  {
    "id": "MON-070",
    "name": "Nạc dăm heo",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G75,I75"
  },
  {
    "id": "MON-071",
    "name": "Ba chỉ bò",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G76,I76"
  },
  {
    "id": "MON-072",
    "name": "Gù bò",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G77,I77"
  },
  {
    "id": "MON-073",
    "name": "Bắp hoa bò",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G78,I78"
  },
  {
    "id": "MON-074",
    "name": "Cá basa",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G79,I79"
  },
  {
    "id": "MON-075",
    "name": "Cá diêu hồng",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G80,I80"
  },
  {
    "id": "MON-076",
    "name": "Tôm",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G81,I81"
  },
  {
    "id": "MON-077",
    "name": "Mực",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G82,I82"
  },
  {
    "id": "MON-078",
    "name": "Bào ngư",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G83,I83"
  },
  {
    "id": "MON-079",
    "name": "Nghêu",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G84,I84"
  },
  {
    "id": "MON-080",
    "name": "Sò điệp",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G85,I85"
  },
  {
    "id": "MON-081",
    "name": "Chả tôm",
    "variant": null,
    "group": "Thịt và hải sản",
    "priceVnd": 60000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G86,I86"
  },
  {
    "id": "MON-082",
    "name": "Trứng gà",
    "variant": "Tại chỗ",
    "group": "Món chính",
    "priceVnd": 10000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G87,I87"
  },
  {
    "id": "MON-083",
    "name": "Miến đậu xanh",
    "variant": "Tại chỗ",
    "group": "Món chính",
    "priceVnd": 10000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G88,I88"
  },
  {
    "id": "MON-084",
    "name": "Mì gói",
    "variant": "Mang về",
    "group": "Món chính",
    "priceVnd": 10000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G89,I89"
  },
  {
    "id": "MON-085",
    "name": "Bún",
    "variant": "Mang về",
    "group": "Món chính",
    "priceVnd": 10000,
    "unit": "phần",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G90,I90"
  },
  {
    "id": "MON-086",
    "name": "Đổi ba chỉ bò",
    "variant": null,
    "group": "Phụ thu lựa chọn trong lẩu",
    "priceVnd": 20000,
    "unit": "lựa chọn",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G91,I91"
  },
  {
    "id": "MON-087",
    "name": "Đổi gù bò",
    "variant": null,
    "group": "Phụ thu lựa chọn trong lẩu",
    "priceVnd": 20000,
    "unit": "lựa chọn",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G92,I92"
  },
  {
    "id": "MON-088",
    "name": "Đổi bắp hoa bò",
    "variant": null,
    "group": "Phụ thu lựa chọn trong lẩu",
    "priceVnd": 30000,
    "unit": "lựa chọn",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G93,I93"
  },
  {
    "id": "MON-089",
    "name": "Đổi cá basa",
    "variant": null,
    "group": "Phụ thu lựa chọn trong lẩu",
    "priceVnd": 20000,
    "unit": "lựa chọn",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G94,I94"
  },
  {
    "id": "MON-090",
    "name": "Đổi cá diêu hồng",
    "variant": null,
    "group": "Phụ thu lựa chọn trong lẩu",
    "priceVnd": 20000,
    "unit": "lựa chọn",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G95,I95"
  },
  {
    "id": "MON-091",
    "name": "Thêm lát thịt",
    "variant": null,
    "group": "Phụ thu lựa chọn trong lẩu",
    "priceVnd": 30000,
    "unit": "lựa chọn",
    "ingredients": null,
    "source": "Menu Quận 7/Bình Tân · Excel Menu!G96,I96"
  }
];
