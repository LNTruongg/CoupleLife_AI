/**
 * Local Verified Location Dataset for Ho Chi Minh City (HCMC)
 *
 * Cung cấp 85+ địa điểm thực tế được xác minh tọa độ GPS, phân cấp theo 4 tầng:
 * 1. district: 24 quận/huyện/thành phố trực thuộc TP.HCM (tọa độ trung tâm hành chính).
 * 2. area: Khu đô thị, khu dân cư, bán đảo, phường nổi bật (tọa độ trung tâm khu vực).
 * 3. street: Tuyến phố ẩm thực, tuyến đường hẹn hò nổi tiếng (tọa độ đại diện trên tuyến).
 * 4. landmark: Địa danh, trung tâm thương mại, công viên, biểu tượng nổi bật (tọa độ GPS chính xác).
 */

export type LocationType = 'landmark' | 'street' | 'area' | 'district';
export type LocationAccuracy = 'exact' | 'centroid' | 'area_center' | 'representative_point';

export interface LocationItem {
  id: string;
  name: string;
  display_name: string;
  district: string;
  latitude: number;
  longitude: number;
  type: LocationType;
  accuracy: LocationAccuracy;
  source: string;
  keywords?: string[];
}

export const HCM_LOCATIONS: LocationItem[] = [
  // =========================================================================
  // TẦNG 1: 24 QUẬN / HUYỆN / THÀNH PHỐ THỦ ĐỨC (Administrative Centroids)
  // =========================================================================
  {
    id: 'district-q1',
    name: 'Quận 1',
    display_name: 'Quận 1 (Trung tâm Sài Gòn)',
    district: 'Quận 1',
    latitude: 10.7769,
    longitude: 106.7009,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q1', 'quan 1', 'trung tam', 'sai gon', 'd1']
  },
  {
    id: 'district-q3',
    name: 'Quận 3',
    display_name: 'Quận 3 (Khu vực trung tâm & biệt thự xưa)',
    district: 'Quận 3',
    latitude: 10.7828,
    longitude: 106.6874,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q3', 'quan 3', 'ho con rua', 'd3']
  },
  {
    id: 'district-q4',
    name: 'Quận 4',
    display_name: 'Quận 4 (Khu phố ẩm thực & Bến Vân Đồn)',
    district: 'Quận 4',
    latitude: 10.7578,
    longitude: 106.7013,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q4', 'quan 4', 'vinh khanh', 'ben van don', 'd4']
  },
  {
    id: 'district-q5',
    name: 'Quận 5',
    display_name: 'Quận 5 (Khu Chợ Lớn / Phố người Hoa)',
    district: 'Quận 5',
    latitude: 10.7554,
    longitude: 106.6664,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q5', 'quan 5', 'cho lon', 'china town', 'd5']
  },
  {
    id: 'district-q6',
    name: 'Quận 6',
    display_name: 'Quận 6 (Hậu Giang - Bình Phú)',
    district: 'Quận 6',
    latitude: 10.7471,
    longitude: 106.6346,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q6', 'quan 6', 'binh phu', 'hau giang']
  },
  {
    id: 'district-q7',
    name: 'Quận 7',
    display_name: 'Quận 7 (Phú Mỹ Hưng & Nam Sài Gòn)',
    district: 'Quận 7',
    latitude: 10.7328,
    longitude: 106.7183,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q7', 'quan 7', 'phu my hung', 'nam sai gon', 'd7']
  },
  {
    id: 'district-q8',
    name: 'Quận 8',
    display_name: 'Quận 8 (Phạm Hùng - Tùng Thiện Vương)',
    district: 'Quận 8',
    latitude: 10.7241,
    longitude: 106.6286,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q8', 'quan 8', 'pham hung']
  },
  {
    id: 'district-q10',
    name: 'Quận 10',
    display_name: 'Quận 10 (Sư Vạn Hạnh & Bắc Hải)',
    district: 'Quận 10',
    latitude: 10.7716,
    longitude: 106.6664,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q10', 'quan 10', 'su van hanh', 'bac hai', 'd10']
  },
  {
    id: 'district-q11',
    name: 'Quận 11',
    display_name: 'Quận 11 (Khu vực Đầm Sen & Lê Đại Hành)',
    district: 'Quận 11',
    latitude: 10.7629,
    longitude: 106.6504,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q11', 'quan 11', 'dam sen']
  },
  {
    id: 'district-q12',
    name: 'Quận 12',
    display_name: 'Quận 12 (An Phú Đông & Quốc Lộ 1A)',
    district: 'Quận 12',
    latitude: 10.8672,
    longitude: 106.6411,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q12', 'quan 12', 'an phu dong']
  },
  {
    id: 'district-binh-thanh',
    name: 'Bình Thạnh',
    display_name: 'Bình Thạnh (Landmark 81, Hàng Xanh, Thanh Đa)',
    district: 'Bình Thạnh',
    latitude: 10.8030,
    longitude: 106.7118,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['binh thanh', 'hang xanh', 'd2', 'nguyen gia tri', 'bt']
  },
  {
    id: 'district-phu-nhuan',
    name: 'Phú Nhuận',
    display_name: 'Phú Nhuận (Phan Xích Long & Phan Đăng Lưu)',
    district: 'Phú Nhuận',
    latitude: 10.7963,
    longitude: 106.6874,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['phu nhuan', 'phan xich long', 'pn']
  },
  {
    id: 'district-go-vap',
    name: 'Gò Vấp',
    display_name: 'Gò Vấp (Quang Trung - Phan Văn Trị)',
    district: 'Gò Vấp',
    latitude: 10.8388,
    longitude: 106.6658,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['go vap', 'quang trung', 'phan van tri', 'gv']
  },
  {
    id: 'district-tan-binh',
    name: 'Tân Bình',
    display_name: 'Tân Bình (Khu Sân bay & Cộng Hòa)',
    district: 'Tân Bình',
    latitude: 10.8015,
    longitude: 106.6557,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['tan binh', 'san bay', 'cong hoa', 'bau cat', 'tb']
  },
  {
    id: 'district-tan-phu',
    name: 'Tân Phú',
    display_name: 'Tân Phú (Lũy Bán Bích - Aeon Mall)',
    district: 'Tân Phú',
    latitude: 10.7901,
    longitude: 106.6282,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['tan phu', 'luy ban bich', 'aeon mall tan phu', 'tp']
  },
  {
    id: 'district-binh-tan',
    name: 'Bình Tân',
    display_name: 'Bình Tân (Tên Lửa & Aeon Mall Bình Tân)',
    district: 'Bình Tân',
    latitude: 10.7654,
    longitude: 106.6037,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['binh tan', 'ten lua', 'aeon binh tan']
  },
  {
    id: 'district-thu-duc',
    name: 'TP. Thủ Đức',
    display_name: 'TP. Thủ Đức (Trung tâm sáng tạo phía Đông)',
    district: 'TP. Thủ Đức',
    latitude: 10.8494,
    longitude: 106.7537,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['thu duc', 'tp thu duc', 'thanh pho thu duc', 'khu cong nghe cao']
  },
  {
    id: 'district-q2-cu',
    name: 'Quận 2 (Cũ)',
    display_name: 'Quận 2 (Thảo Điền - An Phú - Sala)',
    district: 'TP. Thủ Đức',
    latitude: 10.7872,
    longitude: 106.7498,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q2', 'quan 2', 'thao dien', 'an phu', 'sala']
  },
  {
    id: 'district-q9-cu',
    name: 'Quận 9 (Cũ)',
    display_name: 'Quận 9 (Vinhomes Grand Park & Đỗ Xuân Hợp)',
    district: 'TP. Thủ Đức',
    latitude: 10.8428,
    longitude: 106.7942,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['q9', 'quan 9', 'vinhomes grand park', 'do xuan hop']
  },
  {
    id: 'district-hoc-mon',
    name: 'Hóc Môn',
    display_name: 'Huyện Hóc Môn (Bà Điểm - Thị Trấn Hóc Môn)',
    district: 'Hóc Môn',
    latitude: 10.8841,
    longitude: 106.5936,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['hoc mon', 'ba diem']
  },
  {
    id: 'district-cu-chi',
    name: 'Củ Chi',
    display_name: 'Huyện Củ Chi (Thị Trấn Củ Chi)',
    district: 'Củ Chi',
    latitude: 10.9734,
    longitude: 106.4947,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['cu chi', 'dia dao cu chi']
  },
  {
    id: 'district-binh-chanh',
    name: 'Bình Chánh',
    display_name: 'Huyện Bình Chánh (Khu Trung Sơn & Tân Túc)',
    district: 'Bình Chánh',
    latitude: 10.6874,
    longitude: 106.5925,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['binh chanh', 'trung son', 'tan tuc']
  },
  {
    id: 'district-nha-be',
    name: 'Nhà Bè',
    display_name: 'Huyện Nhà Bè (Nguyễn Hữu Thọ & Phước Kiển)',
    district: 'Nhà Bè',
    latitude: 10.6953,
    longitude: 106.7297,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['nha be', 'nguyen huu tho', 'phuoc kien']
  },
  {
    id: 'district-can-gio',
    name: 'Cần Giờ',
    display_name: 'Huyện Cần Giờ (Duyên Hải Nam Sài Gòn)',
    district: 'Cần Giờ',
    latitude: 10.4114,
    longitude: 106.9634,
    type: 'district',
    accuracy: 'centroid',
    source: 'verified_hcm_gis',
    keywords: ['can gio', 'duyen hai']
  },

  // =========================================================================
  // TẦNG 2: KHU ĐÔ THỊ, DÂN CƯ, BÁN ĐẢO & PHƯỜNG TRỌNG ĐIỂM (Area Centers)
  // =========================================================================
  {
    id: 'area-thao-dien',
    name: 'Thảo Điền',
    display_name: 'Khu đô thị Thảo Điền (Quốc tế & Cafe ven sông)',
    district: 'TP. Thủ Đức',
    latitude: 10.8041,
    longitude: 106.7345,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['thao dien', 'lang au', 'xuan thuy', 'quoc kho te', 'quan 2']
  },
  {
    id: 'area-an-phu',
    name: 'An Phú',
    display_name: 'Khu An Phú - An Khánh (Khu dân cư cao cấp)',
    district: 'TP. Thủ Đức',
    latitude: 10.7981,
    longitude: 106.7461,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['an phu', 'an khanh', 'song hanh', 'quan 2']
  },
  {
    id: 'area-sala',
    name: 'KĐT Sala (Thủ Thiêm)',
    display_name: 'Khu Đô Thị Sala Đại Quang Minh (Thủ Thiêm)',
    district: 'TP. Thủ Đức',
    latitude: 10.7708,
    longitude: 106.7214,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['sala', 'thu thiem', 'dai quang minh', 'mai chi tho', 'thiso mall']
  },
  {
    id: 'area-phu-my-hung',
    name: 'Phú Mỹ Hưng',
    display_name: 'Khu Đô Thị Phú Mỹ Hưng (Hồ Bán Nguyệt, Cầu Ánh Sao)',
    district: 'Quận 7',
    latitude: 10.7295,
    longitude: 106.7196,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['phu my hung', 'pmh', 'nguyen van linh', 'quan 7', 'ho ban nguyet']
  },
  {
    id: 'area-vinhomes-central-park',
    name: 'Vinhomes Central Park',
    display_name: 'Khu phức hợp Vinhomes Central Park & Công viên ven sông',
    district: 'Bình Thạnh',
    latitude: 10.7938,
    longitude: 106.7215,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['vinhomes central park', 'vhcp', 'tan cang', 'landmark 81', 'binh thanh']
  },
  {
    id: 'area-vinhomes-grand-park',
    name: 'Vinhomes Grand Park',
    display_name: 'KĐT Vinhomes Grand Park (Công viên Ánh Sáng)',
    district: 'TP. Thủ Đức',
    latitude: 10.8490,
    longitude: 106.8402,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['vinhomes grand park', 'vhgp', 'quan 9', 'thu duc']
  },
  {
    id: 'area-him-lam',
    name: 'KDC Him Lam',
    display_name: 'Khu Dân Cư Him Lam Kênh Tẻ',
    district: 'Quận 7',
    latitude: 10.7482,
    longitude: 106.6998,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['him lam', 'kenh te', 'nguyen thi thap', 'quan 7']
  },
  {
    id: 'area-trung-son',
    name: 'KDC Trung Sơn',
    display_name: 'Khu Dân Cư Trung Sơn (Cầu Him Lam)',
    district: 'Bình Chánh',
    latitude: 10.7424,
    longitude: 106.6853,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['trung son', 'cau him lam', 'nam sai gon']
  },
  {
    id: 'area-diamond-island',
    name: 'Đảo Kim Cương',
    display_name: 'Đảo Kim Cương (Diamond Island Thủ Thiêm)',
    district: 'TP. Thủ Đức',
    latitude: 10.7661,
    longitude: 106.7523,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['dao kim cuong', 'diamond island', 'thanh my loi', 'quan 2']
  },
  {
    id: 'area-thanh-da',
    name: 'Bán đảo Thanh Đa',
    display_name: 'Bán đảo Thanh Đa - Bình Quới (Ẩm thực sinh thái)',
    district: 'Bình Thạnh',
    latitude: 10.8252,
    longitude: 106.7266,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['thanh da', 'binh quoi', 'sinh thai', 'cau kinh', 'binh thanh']
  },
  {
    id: 'area-ben-nghe',
    name: 'Phường Bến Nghé',
    display_name: 'Phường Bến Nghé (Trung tâm Phố đi bộ & Nhà hát)',
    district: 'Quận 1',
    latitude: 10.7778,
    longitude: 106.7025,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['ben nghe', 'dong khoi', 'le loi', 'nguyen hue', 'quan 1']
  },
  {
    id: 'area-ben-thanh',
    name: 'Phường Bến Thành',
    display_name: 'Phường Bến Thành (Khu Chợ Bến Thành & Trương Định)',
    district: 'Quận 1',
    latitude: 10.7719,
    longitude: 106.6961,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['ben thanh', 'cho ben thanh', 'truong dinh', 'quan 1']
  },
  {
    id: 'area-da-kao',
    name: 'Phường Đa Kao',
    display_name: 'Phường Đa Kao (Khu ẩm thực & Cafe boutique)',
    district: 'Quận 1',
    latitude: 10.7889,
    longitude: 106.6983,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['da kao', 'dinh tien hoang', 'dien bien phu', 'quan 1']
  },
  {
    id: 'area-tan-dinh',
    name: 'Phường Tân Định',
    display_name: 'Phường Tân Định (Nhà thờ Màu Hồng & Chợ Tân Định)',
    district: 'Quận 1',
    latitude: 10.7903,
    longitude: 106.6908,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['tan dinh', 'hai ba trung', 'nha tho tan dinh', 'quan 1']
  },
  {
    id: 'area-cho-lon',
    name: 'Khu Chợ Lớn',
    display_name: 'Khu Ẩm Thực Chợ Lớn (Văn hóa Trung Hoa & Ẩm thực đêm)',
    district: 'Quận 5',
    latitude: 10.7511,
    longitude: 106.6577,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['cho lon', 'hai thuong lan ong', 'chau van liem', 'quan 5']
  },
  {
    id: 'area-bui-vien',
    name: 'Phố Tây Bùi Viện',
    display_name: 'Phố Tây Bùi Viện - Phạm Ngũ Lão (Sôi động ban đêm)',
    district: 'Quận 1',
    latitude: 10.7675,
    longitude: 106.6934,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['bui vien', 'pho tay', 'pham ngu lao', 'de tham', 'quan 1']
  },
  {
    id: 'area-hang-xanh',
    name: 'Ngã tư Hàng Xanh',
    display_name: 'Khu vực Ngã tư Hàng Xanh (Bạch Đằng - Xô Viết Nghệ Tĩnh)',
    district: 'Bình Thạnh',
    latitude: 10.8016,
    longitude: 106.7113,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['hang xanh', 'nga tu hang xanh', 'xo viet nghe tinh', 'binh thanh']
  },
  {
    id: 'area-bac-hai',
    name: 'Cư xá Bắc Hải',
    display_name: 'Khu Cư xá Bắc Hải (Thế giới cafe sân vườn & ẩm thực)',
    district: 'Quận 10',
    latitude: 10.7801,
    longitude: 106.6622,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['bac hai', 'cu xa bac hai', 'dong nai', 'cuu long', 'quan 10']
  },
  {
    id: 'area-bau-cat',
    name: 'Khu Bàu Cát',
    display_name: 'Khu Dân Cư Bàu Cát - Đồng Đen',
    district: 'Tân Bình',
    latitude: 10.7915,
    longitude: 106.6433,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['bau cat', 'dong den', 'truong chinh', 'tan binh']
  },
  {
    id: 'area-k300',
    name: 'Khu K300 Cộng Hòa',
    display_name: 'Khu K300 - A4 Cộng Hòa (Ẩm thực văn phòng & cafe chill)',
    district: 'Tân Bình',
    latitude: 10.8021,
    longitude: 106.6515,
    type: 'area',
    accuracy: 'area_center',
    source: 'verified_hcm_geo',
    keywords: ['k300', 'cong hoa', 'a4', 'tan binh']
  },

  // =========================================================================
  // TẦNG 3: TUYẾN ĐƯỜNG & PHỐ ẨM THỰC HẸN HÒ NỔI TIẾNG (Street Corridors)
  // =========================================================================
  {
    id: 'street-phan-xich-long',
    name: 'Phan Xích Long',
    display_name: 'Phố ẩm thực Phan Xích Long (Thiên đường ăn uống)',
    district: 'Phú Nhuận',
    latitude: 10.7963,
    longitude: 106.6874,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['phan xich long', 'pxl', 'am thuc', 'hoa phuong', 'phu nhuan']
  },
  {
    id: 'street-nguyen-hue',
    name: 'Phố đi bộ Nguyễn Huệ',
    display_name: 'Phố đi bộ Nguyễn Huệ (Đi dạo, hẹn hò & cafe chung cư)',
    district: 'Quận 1',
    latitude: 10.7744,
    longitude: 106.7032,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['nguyen hue', 'pho di bo', 'chung cu 42 nguyen hue', 'quan 1']
  },
  {
    id: 'street-dong-khoi',
    name: 'Đường Đồng Khởi',
    display_name: 'Đường Đồng Khởi (Đại lộ thời trang & nhà hàng sang trọng)',
    district: 'Quận 1',
    latitude: 10.7766,
    longitude: 106.7042,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['dong khoi', 'nha hat thanh pho', 'luxury', 'quan 1']
  },
  {
    id: 'street-thao-dien-street',
    name: 'Đường Thảo Điền',
    display_name: 'Đường Thảo Điền (Bistro Tây, bar cocktail & bánh ngọt)',
    district: 'TP. Thủ Đức',
    latitude: 10.8045,
    longitude: 106.7328,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['duong thao dien', 'cocktail bar', 'bistro', 'quan 2']
  },
  {
    id: 'street-xuan-thuy',
    name: 'Đường Xuân Thủy',
    display_name: 'Đường Xuân Thủy, Thảo Điền (Nhà hàng Fusion & Pub chill)',
    district: 'TP. Thủ Đức',
    latitude: 10.8052,
    longitude: 106.7348,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['xuan thuy', 'thao dien', 'fusion', 'pub', 'quan 2']
  },
  {
    id: 'street-tran-nao',
    name: 'Đường Trần Não',
    display_name: 'Đường Trần Não (Phố ẩm thực nướng, lẩu & hải sản)',
    district: 'TP. Thủ Đức',
    latitude: 10.7912,
    longitude: 106.7314,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['tran nao', 'hai san', 'lau nuong', 'quan 2']
  },
  {
    id: 'street-su-van-hanh',
    name: 'Đường Sư Vạn Hạnh',
    display_name: 'Đường Sư Vạn Hạnh (Trục vui chơi, Vạn Hạnh Mall, trà sữa)',
    district: 'Quận 10',
    latitude: 10.7712,
    longitude: 106.6681,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['su van hanh', 'svh', 'van hanh mall', 'tra sua', 'quan 10']
  },
  {
    id: 'street-nguyen-gia-tri',
    name: 'Đường Nguyễn Gia Trí (D2)',
    display_name: 'Đường Nguyễn Gia Trí - D2 (Khu ăn vặt sinh viên & cafe trẻ)',
    district: 'Bình Thạnh',
    latitude: 10.8047,
    longitude: 106.7161,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['nguyen gia tri', 'd2', 'ung van khiem', 'binh thanh']
  },
  {
    id: 'street-vo-van-ngan',
    name: 'Đường Võ Văn Ngân',
    display_name: 'Đường Võ Văn Ngân (Trục trung tâm sầm uất Thủ Đức)',
    district: 'TP. Thủ Đức',
    latitude: 10.8512,
    longitude: 106.7621,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['vo van ngan', 'vincom thu duc', 'cho thu duc']
  },
  {
    id: 'street-pham-van-dong',
    name: 'Đại lộ Phạm Văn Đồng',
    display_name: 'Đại lộ Phạm Văn Đồng (Tuyến đường bia craft & rooftop chill)',
    district: 'Bình Thạnh',
    latitude: 10.8241,
    longitude: 106.6998,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['pham van dong', 'pvd', 'bia craft', 'rooftop', 'go vap', 'binh thanh']
  },
  {
    id: 'street-pham-viet-chanh',
    name: 'Phố Phạm Viết Chánh',
    display_name: 'Phố ẩm thực Phạm Viết Chánh (Khu phố Nhật & Cocktail Bar ấm cúng)',
    district: 'Bình Thạnh',
    latitude: 10.7891,
    longitude: 106.7115,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['pham viet chanh', 'pvc', 'pho nhat nho', 'cocktail', 'binh thanh']
  },
  {
    id: 'street-vinh-khanh',
    name: 'Phố ẩm thực Vĩnh Khánh',
    display_name: 'Phố ẩm thực Ốc & Hải sản Vĩnh Khánh',
    district: 'Quận 4',
    latitude: 10.7601,
    longitude: 106.7022,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['vinh khanh', 'pho oc', 'hai san', 'quan 4']
  },
  {
    id: 'street-nguyen-trai',
    name: 'Đường Nguyễn Trãi',
    display_name: 'Đường Nguyễn Trãi (Phố thời trang & ẩm thực Chợ Quán)',
    district: 'Quận 5',
    latitude: 10.7605,
    longitude: 106.6812,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['nguyen trai', 'thoi trang', 'cho quan', 'quan 1', 'quan 5']
  },
  {
    id: 'street-co-giang',
    name: 'Đường Cô Giang - Cô Bắc',
    display_name: 'Khu ẩm thực Cô Giang - Cô Bắc (Ăn đêm Quận 1)',
    district: 'Quận 1',
    latitude: 10.7621,
    longitude: 106.6953,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['co giang', 'co bac', 'an dem', 'quan 1']
  },
  {
    id: 'street-hoang-sa',
    name: 'Kênh Nhiêu Lộc (Hoàng Sa - Trường Sa)',
    display_name: 'Tuyến bờ kè Hoàng Sa - Trường Sa (Cafe ngắm kênh mát mẻ)',
    district: 'Quận 3',
    latitude: 10.7915,
    longitude: 106.6881,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['hoang sa', 'truong sa', 'bo ke', 'nhieu loc', 'quan 3', 'phu nhuan']
  },
  {
    id: 'street-tu-xuong',
    name: 'Đường Tú Xương',
    display_name: 'Đường Tú Xương (Biệt thự Pháp cổ, không gian lãng mạn)',
    district: 'Quận 3',
    latitude: 10.7818,
    longitude: 106.6865,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['tu xuong', 'biet thu phap', 'lang man', 'quan 3']
  },
  {
    id: 'street-ngo-duc-ke',
    name: 'Đường Ngô Đức Kế',
    display_name: 'Đường Ngô Đức Kế (Trà sữa, ẩm thực sầm uất cạnh Nguyễn Huệ)',
    district: 'Quận 1',
    latitude: 10.7731,
    longitude: 106.7051,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['ngo duc ke', 'tra sua', 'canh nguyen hue', 'quan 1']
  },
  {
    id: 'street-le-thanh-ton',
    name: 'Khu Little Japan (Lê Thánh Tôn)',
    display_name: 'Khu Little Japan Lê Thánh Tôn - Thái Văn Lung (Ramen, Izakaya)',
    district: 'Quận 1',
    latitude: 10.7792,
    longitude: 106.7035,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['le thanh ton', 'thai van lung', 'little japan', 'izakaya', 'ramen', 'quan 1']
  },
  {
    id: 'street-nguyen-thi-minh-khai',
    name: 'Đường Nguyễn Thị Minh Khai',
    display_name: 'Đường Nguyễn Thị Minh Khai (Giao thoa Quận 1 & Quận 3)',
    district: 'Quận 1',
    latitude: 10.7762,
    longitude: 106.6924,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['nguyen thi minh khai', 'ntmk', 'tao dan', 'quan 1', 'quan 3']
  },
  {
    id: 'street-tran-hung-dao',
    name: 'Đường Trần Hưng Đạo',
    display_name: 'Đường Trần Hưng Đạo (Đại lộ kết nối Sài Gòn - Chợ Lớn)',
    district: 'Quận 5',
    latitude: 10.7582,
    longitude: 106.6801,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['tran hung dao', 'dai lo sai gon cho lon', 'quan 5']
  },
  {
    id: 'street-pasteur',
    name: 'Đường Pasteur',
    display_name: 'Đường Pasteur (Bia thủ công Pasteur Street & Cafe sân vườn)',
    district: 'Quận 3',
    latitude: 10.7812,
    longitude: 106.6951,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['pasteur', 'pasteur street brewing', 'cafe', 'quan 3']
  },
  {
    id: 'street-ly-tu-trong',
    name: 'Đường Lý Tự Trọng',
    display_name: 'Đường Lý Tự Trọng (Tổ hợp The New Playground & Dining)',
    district: 'Quận 1',
    latitude: 10.7752,
    longitude: 106.6991,
    type: 'street',
    accuracy: 'representative_point',
    source: 'verified_hcm_geo',
    keywords: ['ly tu trong', 'the new playground', 'quan 1']
  },

  // =========================================================================
  // TẦNG 4: ĐỊA DANH, BIỂU TƯỢNG & TTTM NỔI BẬT (Exact Landmarks)
  // =========================================================================
  {
    id: 'landmark-landmark-81',
    name: 'Landmark 81',
    display_name: 'Tòa nhà Landmark 81 (Vinhomes Central Park)',
    district: 'Bình Thạnh',
    latitude: 10.7951,
    longitude: 106.7218,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['landmark 81', 'l81', 'toa nha cao nhat', 'vincom landmark 81', 'binh thanh']
  },
  {
    id: 'landmark-bitexco',
    name: 'Bitexco Financial Tower',
    display_name: 'Tòa tháp Bitexco Financial Tower (Quận 1)',
    district: 'Quận 1',
    latitude: 10.7717,
    longitude: 106.7044,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['bitexco', 'hai trieu', 'skydeck', 'quan 1']
  },
  {
    id: 'landmark-cho-ben-thanh',
    name: 'Chợ Bến Thành',
    display_name: 'Chợ Bến Thành (Biểu tượng di sản trung tâm)',
    district: 'Quận 1',
    latitude: 10.7725,
    longitude: 106.6980,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['cho ben thanh', 'ben thanh market', 'ga metro ben thanh', 'quan 1']
  },
  {
    id: 'landmark-nha-tho-duc-ba',
    name: 'Nhà thờ Đức Bà',
    display_name: 'Nhà thờ Đức Bà Sài Gòn (Công xã Paris)',
    district: 'Quận 1',
    latitude: 10.7798,
    longitude: 106.6990,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['nha tho duc ba', 'cong xa paris', 'quan 1']
  },
  {
    id: 'landmark-buu-dien-tp',
    name: 'Bưu điện Trung tâm',
    display_name: 'Bưu điện Trung tâm Thành phố (Kiến trúc cổ điển)',
    district: 'Quận 1',
    latitude: 10.7799,
    longitude: 106.6999,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['buu dien thanh pho', 'buu dien trung tam', 'quan 1']
  },
  {
    id: 'landmark-nha-hat-tp',
    name: 'Nhà hát Thành phố',
    display_name: 'Nhà hát Lớn TP.HCM (Saigon Opera House)',
    district: 'Quận 1',
    latitude: 10.7767,
    longitude: 106.7032,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['nha hat thanh pho', 'opera house', 'cong truong lam son', 'quan 1']
  },
  {
    id: 'landmark-dinh-doc-lap',
    name: 'Dinh Độc Lập',
    display_name: 'Dinh Độc Lập / Hội trường Thống Nhất (Nam Kỳ Khởi Nghĩa)',
    district: 'Quận 1',
    latitude: 10.7770,
    longitude: 106.6954,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['dinh doc lap', 'hoi truong thong nhat', 'nam ky khoi nghia', 'quan 1']
  },
  {
    id: 'landmark-ho-con-rua',
    name: 'Hồ Con Rùa',
    display_name: 'Hồ Con Rùa (Công trường Quốc Tế - Điểm hẹn hò thanh xuân)',
    district: 'Quận 3',
    latitude: 10.7827,
    longitude: 106.6961,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['ho con rua', 'cong truong quoc te', 'pham ngoc thach', 'quan 3']
  },
  {
    id: 'landmark-cau-anh-sao',
    name: 'Cầu Ánh Sao',
    display_name: 'Cầu Ánh Sao & Hồ Bán Nguyệt (Địa điểm hẹn hò lãng mạn)',
    district: 'Quận 7',
    latitude: 10.7188,
    longitude: 106.7202,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['cau anh sao', 'ho ban nguyet', 'starlight bridge', 'quan 7']
  },
  {
    id: 'landmark-ben-bach-dang',
    name: 'Bến Bạch Đằng & Waterbus',
    display_name: 'Ga Tàu Thủy Bến Bạch Đằng (Waterbus & Công viên bờ sông)',
    district: 'Quận 1',
    latitude: 10.7733,
    longitude: 106.7072,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['ben bach dang', 'waterbus', 'cong vien bo song', 'ton duc thang', 'quan 1']
  },
  {
    id: 'landmark-ga-sai-gon',
    name: 'Ga Sài Gòn',
    display_name: 'Ga Sài Gòn (Đường Nguyễn Thông)',
    district: 'Quận 3',
    latitude: 10.7825,
    longitude: 106.6775,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['ga sai gon', 'nguyen thong', 'tau hoa', 'quan 3']
  },
  {
    id: 'landmark-san-bay-tns',
    name: 'Sân bay Tân Sơn Nhất',
    display_name: 'Cảng Hàng Không Quốc Tế Tân Sơn Nhất',
    district: 'Tân Bình',
    latitude: 10.8188,
    longitude: 106.6519,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['san bay', 'tan son nhat', 'tsn', 'ga quoc noi', 'ga quoc te', 'tan binh']
  },
  {
    id: 'landmark-crescent-mall',
    name: 'Crescent Mall',
    display_name: 'TTTM Crescent Mall (Phú Mỹ Hưng)',
    district: 'Quận 7',
    latitude: 10.7297,
    longitude: 106.7225,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['crescent mall', 'ho ban nguyet', 'phu my hung', 'quan 7']
  },
  {
    id: 'landmark-sc-vivocity',
    name: 'SC VivoCity',
    display_name: 'TTTM SC VivoCity (Nguyễn Văn Linh)',
    district: 'Quận 7',
    latitude: 10.7323,
    longitude: 106.7058,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['sc vivocity', 'vivocity', 'nguyen van linh', 'quan 7']
  },
  {
    id: 'landmark-saigon-centre',
    name: 'Saigon Centre / Takashimaya',
    display_name: 'Saigon Centre - Takashimaya (Lê Lợi - Nam Kỳ Khởi Nghĩa)',
    district: 'Quận 1',
    latitude: 10.7736,
    longitude: 106.7011,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['saigon centre', 'takashimaya', 'le loi', 'quan 1']
  },
  {
    id: 'landmark-vincom-dong-khoi',
    name: 'Vincom Đồng Khởi',
    display_name: 'Vincom Center Đồng Khởi (Lê Thánh Tôn - Đồng Khởi)',
    district: 'Quận 1',
    latitude: 10.7779,
    longitude: 106.7027,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['vincom dong khoi', 'vincom center', 'le thanh ton', 'quan 1']
  },
  {
    id: 'landmark-van-hanh-mall',
    name: 'Vạn Hạnh Mall',
    display_name: 'TTTM Vạn Hạnh Mall (Sư Vạn Hạnh)',
    district: 'Quận 10',
    latitude: 10.7702,
    longitude: 106.6698,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['van hanh mall', 'vhm', 'su van hanh', 'quan 10']
  },
  {
    id: 'landmark-gigamall',
    name: 'Gigamall Phạm Văn Đồng',
    display_name: 'TTTM Gigamall (Phạm Văn Đồng, Hiệp Bình Chánh)',
    district: 'TP. Thủ Đức',
    latitude: 10.8277,
    longitude: 106.7212,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['gigamall', 'pham van dong', 'hiep binh chanh', 'thu duc']
  },
  {
    id: 'landmark-cong-vien-gia-dinh',
    name: 'Công viên Gia Định',
    display_name: 'Công viên Gia Định (Hoàng Minh Giám)',
    district: 'Gò Vấp',
    latitude: 10.8138,
    longitude: 106.6762,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['cong vien gia dinh', 'hoang minh giam', 'go vap', 'phu nhuan']
  },
  {
    id: 'landmark-cong-vien-tao-dan',
    name: 'Công viên Tao Đàn',
    display_name: 'Công viên Tao Đàn (Trương Định - Nguyễn Thị Minh Khai)',
    district: 'Quận 1',
    latitude: 10.7741,
    longitude: 106.6917,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['tao dan', 'cong vien tao dan', 'truong dinh', 'quan 1']
  },
  {
    id: 'landmark-thao-cam-vien',
    name: 'Thảo Cầm Viên Sài Gòn',
    display_name: 'Thảo Cầm Viên Sài Gòn (Sở thú Sài Gòn - Nguyễn Bỉnh Khiêm)',
    district: 'Quận 1',
    latitude: 10.7876,
    longitude: 106.7053,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['thao cam vien', 'so thu', 'nguyen binh khiem', 'quan 1']
  },
  {
    id: 'landmark-binh-quoi-1',
    name: 'KDL Bình Quới 1',
    display_name: 'Khu Du Lịch Bình Quới 1 (Bình Quới, Thanh Đa)',
    district: 'Bình Thạnh',
    latitude: 10.8351,
    longitude: 106.7483,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['binh quoi', 'binh quoi 1', 'kdl binh quoi', 'thanh da', 'binh thanh']
  },
  {
    id: 'landmark-vincom-thao-dien',
    name: 'Vincom Mega Mall Thảo Điền',
    display_name: 'Vincom Mega Mall Thảo Điền (Xa Lộ Hà Nội)',
    district: 'TP. Thủ Đức',
    latitude: 10.8035,
    longitude: 106.7412,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['vincom thao dien', 'mega mall thao dien', 'xa lo ha noi', 'quan 2']
  },
  {
    id: 'landmark-thiso-mall-sala',
    name: 'Thiso Mall Sala',
    display_name: 'Thiso Mall Sala (Mai Chí Thọ, Thủ Thiêm)',
    district: 'TP. Thủ Đức',
    latitude: 10.7705,
    longitude: 106.7231,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['thiso mall', 'sala', 'mai chi tho', 'emart sala', 'thu thiem']
  },
  {
    id: 'landmark-diamond-plaza',
    name: 'Diamond Plaza',
    display_name: 'Diamond Plaza (Lê Duẩn - Phạm Ngọc Thạch)',
    district: 'Quận 1',
    latitude: 10.7811,
    longitude: 106.6989,
    type: 'landmark',
    accuracy: 'exact',
    source: 'verified_hcm_gps',
    keywords: ['diamond plaza', 'le duan', 'nha tho duc ba', 'quan 1']
  }
];

/**
 * Hàm loại bỏ dấu tiếng Việt để phục vụ tìm kiếm mềm dẻo không dấu / có dấu
 */
export function removeVietnameseDiacritics(str: string): string {
  if (!str) return '';
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

/**
 * Tìm kiếm danh sách địa điểm theo từ khóa (tiếng Việt có dấu / không dấu)
 * Sắp xếp ưu tiên:
 * 1. Khớp chính xác tên hoặc id
 * 2. Bắt đầu bằng từ khóa
 * 3. Chứa từ khóa trong tên / display_name / keywords
 */
export function searchLocations(query: string, maxResults: number = 12): LocationItem[] {
  if (!query || !query.trim()) {
    // Trả về top địa điểm phổ biến làm gợi ý mặc định
    return HCM_LOCATIONS.slice(0, maxResults);
  }

  const rawQuery = query.trim().toLowerCase();
  const normalizedQuery = removeVietnameseDiacritics(query);

  const scored = HCM_LOCATIONS.map((item) => {
    const rawName = item.name.toLowerCase();
    const rawDisplayName = item.display_name.toLowerCase();
    const normName = removeVietnameseDiacritics(item.name);
    const normDisplayName = removeVietnameseDiacritics(item.display_name);
    const normDistrict = removeVietnameseDiacritics(item.district);
    const keywords = (item.keywords || []).map((k) => removeVietnameseDiacritics(k));

    let score = 0;

    // Khớp chính xác
    if (rawName === rawQuery || normName === normalizedQuery) {
      score = 100;
    } else if (normName.startsWith(normalizedQuery)) {
      score = 80;
    } else if (normDisplayName.startsWith(normalizedQuery)) {
      score = 70;
    } else if (keywords.some((k) => k === normalizedQuery)) {
      score = 75;
    } else if (keywords.some((k) => k.startsWith(normalizedQuery))) {
      score = 60;
    } else if (normName.includes(normalizedQuery)) {
      score = 50;
    } else if (normDisplayName.includes(normalizedQuery)) {
      score = 40;
    } else if (normDistrict.includes(normalizedQuery)) {
      score = 30;
    } else if (keywords.some((k) => k.includes(normalizedQuery))) {
      score = 25;
    }

    return { item, score };
  });

  return scored
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((entry) => entry.item);
}

/**
 * Tìm địa điểm gần nhất trong dataset dựa theo tọa độ GPS (Haversine)
 */
export function findNearestLocation(
  lat: number,
  lng: number
): { location: LocationItem; distanceKm: number } | null {
  if (HCM_LOCATIONS.length === 0) return null;

  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371; // Bán kính Trái Đất (km)

  let nearest: LocationItem = HCM_LOCATIONS[0];
  let minDistance = Infinity;

  for (const loc of HCM_LOCATIONS) {
    const dLat = toRad(loc.latitude - lat);
    const dLng = toRad(loc.longitude - lng);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat)) * Math.cos(toRad(loc.latitude)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const d = R * c;

    if (d < minDistance) {
      minDistance = d;
      nearest = loc;
    }
  }

  return { location: nearest, distanceKm: Math.round(minDistance * 10) / 10 };
}
