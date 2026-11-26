/**
 * Numerology Engine (Thần Số Học Pythagoras)
 * Nguồn tham khảo: repo_add/numeron (Michael Borck, MIT License)
 * Tính toán thuần client-side trên React State, không lưu trữ dữ liệu, không gửi API.
 * Hỗ trợ kiểm tra năm nhuận nghiêm ngặt, Master Numbers (11, 22, 33) và phân tích tương hợp cặp đôi không điểm số giả tạo.
 */

export interface SingleCalculationBreakdown {
  displayDate: string;
  day: number;
  month: number;
  year: number;
  dayReduced: number;
  dayStepText: string;
  monthReduced: number;
  monthStepText: string;
  yearReduced: number;
  yearStepText: string;
  sumFormula: string;
  sumValue: number;
  reductionText: string;
  finalValue: number;
  isMasterNumber: boolean;
  masterNote?: string;
}

export interface CoupleCalculationBreakdown {
  person1Date: string;
  person1Number: number;
  person1Title: string;
  person2Date: string;
  person2Number: number;
  person2Title: string;
  sumFormula: string;
  combinedSum: number;
  reductionText: string;
  finalSynergy: number;
  isMasterSynergy: boolean;
  masterNote?: string;
}

export interface LifePathResult {
  value: number;
  isMasterNumber: boolean;
  rawDate: string;
  trace: string[];
  breakdown: SingleCalculationBreakdown;
  title: string;
  keywords: string;
  personality: string;
  loveStyle: string;
  caution: string;
  growthAdvice: string;
}

export interface CoupleCompatibilityResult {
  person1: LifePathResult;
  person2: LifePathResult;
  synergyNumber: number;
  isMasterSynergy: boolean;
  synergyTrace: string[];
  synergyBreakdown: CoupleCalculationBreakdown;
  synergyTitle: string;
  synergyDescription: string;
  strengths: string;
  frictionPoints: string;
  communicationTip: string;
  dateSuggestion: string;
}

const MASTER_NUMBERS = new Set([11, 22, 33]);

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Format raw user input into DD/MM/YYYY format.
 * Automatically inserts '/' when typing continuous digits (e.g. '29102005' -> '29/10/2005').
 */
export function formatBirthDateInput(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) {
    return digits;
  }
  if (digits.length <= 4) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Parse DD/MM/YYYY, YYYY-MM-DD or 8 continuous digits into numeric day, month, year.
 */
export function parseBirthDateInput(input: string): {
  day: number;
  month: number;
  year: number;
  isoDate: string;
  displayDate: string;
} | null {
  if (!input || !input.trim()) return null;
  const trimmed = input.trim();

  let day = 0;
  let month = 0;
  let year = 0;

  if (trimmed.includes('/')) {
    const parts = trimmed.split('/');
    if (parts.length !== 3) return null;
    day = Number(parts[0]);
    month = Number(parts[1]);
    year = Number(parts[2]);
  } else if (trimmed.includes('-')) {
    const parts = trimmed.split('-');
    if (parts.length !== 3) return null;
    year = Number(parts[0]);
    month = Number(parts[1]);
    day = Number(parts[2]);
  } else {
    const digits = trimmed.replace(/\D/g, '');
    if (digits.length !== 8) return null;
    day = Number(digits.slice(0, 2));
    month = Number(digits.slice(2, 4));
    year = Number(digits.slice(4, 8));
  }

  if (isNaN(day) || isNaN(month) || isNaN(year) || day <= 0 || month <= 0 || year <= 0) {
    return null;
  }

  const isoDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  const displayDate = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
  return { day, month, year, isoDate, displayDate };
}

export function validateBirthDate(dateStr: string): {
  valid: boolean;
  error?: string;
  parsed?: { day: number; month: number; year: number; isoDate: string; displayDate: string };
} {
  if (!dateStr || !dateStr.trim()) {
    return { valid: false, error: 'Vui lòng nhập ngày sinh (định dạng DD/MM/YYYY)' };
  }

  const parsed = parseBirthDateInput(dateStr);
  if (!parsed) {
    const digits = dateStr.replace(/\D/g, '');
    if (digits.length > 0 && digits.length < 8) {
      return { valid: false, error: 'Vui lòng nhập đủ 8 chữ số ngày, tháng, năm sinh (DD/MM/YYYY)' };
    }
    return { valid: false, error: 'Định dạng ngày sinh không hợp lệ (DD/MM/YYYY)' };
  }

  const { day, month, year } = parsed;

  if (year < 1900) {
    return { valid: false, error: 'Năm sinh không thể trước năm 1900' };
  }

  const now = new Date();
  const currentYear = now.getFullYear();
  if (year > currentYear) {
    return { valid: false, error: 'Năm sinh không thể ở tương lai' };
  }

  if (month < 1 || month > 12) {
    return { valid: false, error: 'Tháng sinh không hợp lệ (phải từ 01 đến 12)' };
  }

  const daysInMonths = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  const maxDay = daysInMonths[month - 1];

  if (day < 1 || day > maxDay) {
    if (day === 0) {
      return { valid: false, error: 'Ngày sinh không thể là 00' };
    }
    if (month === 2 && day === 29) {
      return { valid: false, error: `Năm ${year} không phải năm nhuận, tháng 2 chỉ có 28 ngày` };
    }
    return { valid: false, error: `Tháng ${month} năm ${year} chỉ có tối đa ${maxDay} ngày` };
  }

  const birthDate = new Date(year, month - 1, day);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (birthDate > today) {
    return { valid: false, error: 'Ngày sinh không thể ở tương lai' };
  }

  return { valid: true, parsed };
}

export function reduceNumber(n: number, stopAtMaster = true): { value: number; steps: string[] } {
  const steps: string[] = [String(n)];
  let current = n;

  while (current > 9 && !(stopAtMaster && MASTER_NUMBERS.has(current))) {
    const digits = String(current).split('').map(Number);
    const next = digits.reduce((a, b) => a + b, 0);
    steps.push(`${digits.join(' + ')} = ${next}`);
    current = next;
  }

  return {
    value: current,
    steps
  };
}

export const LIFE_PATH_DATA: Record<number, {
  title: string;
  keywords: string;
  personality: string;
  loveStyle: string;
  caution: string;
  growthAdvice: string;
}> = {
  1: {
    title: 'Người Tiên Phong Độc Lập',
    keywords: 'Bản lĩnh · Độc lập · Quyết đoán',
    personality: 'Bạn có nguồn năng lượng tự chủ mạnh mẽ, dám nghĩ dám làm và luôn muốn dẫn dắt cuộc sống của chính mình theo hướng tích cực.',
    loveStyle: 'Trong tình yêu, bạn chân thành, bảo bọc và đầy đam mê. Bạn tôn trọng những người tự tin và ngưỡng mộ sự tự lập của đối phương.',
    caution: 'Đôi khi cái tôi cao hoặc mong muốn tự kiểm soát có thể khiến người ấy thấy bị lấn át. Học cách lắng nghe và san sẻ quyền quyết định.',
    growthAdvice: 'Tập nói ra những khoảnh khắc bạn cảm thấy yếu mềm; sự chia sẻ đó sẽ khiến đối phương cảm nhận được sự tin tưởng sâu sắc.'
  },
  2: {
    title: 'Sứ Giả Gắn Kết & Thấu Cảm',
    keywords: 'Dịu dàng · Tinh tế · Hòa ái',
    personality: 'Bạn sở hữu sự nhạy cảm tuyệt vời với cảm xúc của người khác, luôn hướng tới sự hòa thuận và tạo bầu không khí ấm áp.',
    loveStyle: 'Bạn yêu bằng sự chăm sóc ân cần, lắng nghe sâu sắc và luôn ưu tiên cảm nhận của đối phương lên hàng đầu.',
    caution: 'Dễ nuốt ấm ức vào trong để giữ hòa khí hoặc quá phụ thuộc vào sự công nhận của người ấy. Cần học cách nói “không” lành mạnh.',
    growthAdvice: 'Thẳng thắn bày tỏ mong muốn của mình thay vì chờ người ấy tự đoán; mối quan hệ sẽ càng bền chặt khi bạn thành thật với chính mình.'
  },
  3: {
    title: 'Ngọn Lửa Sáng Tạo & Lạc Quan',
    keywords: 'Tươi vui · Biểu đạt · Tràn đầy cảm hứng',
    personality: 'Bạn mang đến niềm vui, sự hài hước và năng lượng tích cực tự nhiên cho bất kỳ nơi nào bạn bước tới.',
    loveStyle: 'Trong tình cảm, bạn thích sự lãng mạn đầy màu sắc, những buổi hẹn thú vị và luôn muốn chia sẻ mọi câu chuyện vui buồn cùng người thương.',
    caution: 'Đôi khi dễ thay đổi tâm trạng hoặc né tránh những cuộc trò chuyện nghiêm túc khi có khúc mắc. Cần sự kiên định trong cam kết dài hạn.',
    growthAdvice: 'Cùng người ấy đối diện với những nốt trầm trong mối quan hệ; sự trưởng thành cùng nhau quý giá hơn chỉ là những niềm vui bề nổi.'
  },
  4: {
    title: 'Bến Đỗ Vững Vàng & Thực Tế',
    keywords: 'Đáng tin cậy · Thực tế · Trách nhiệm',
    personality: 'Bạn coi trọng sự ổn định, có tổ chức và luôn kiên trì xây dựng cuộc sống trên nền tảng vững chắc và an toàn.',
    loveStyle: 'Bạn không thích những lời hứa sáo rỗng mà thể hiện tình cảm qua những hành động quan tâm thực tế, sự đồng hành bền bỉ và trách nhiệm.',
    caution: 'Có thể hơi cứng nhắc hoặc đặt nặng tính nguyên tắc khiến sự lãng mạn bị khô cứng. Học cách linh hoạt đón nhận những bất ngờ nhỏ.',
    growthAdvice: 'Dành không gian cho những ngẫu hứng bất ngờ, bày tỏ cảm xúc bằng lời nói nhiều hơn để người ấy cảm nhận được sự ngọt ngào.'
  },
  5: {
    title: 'Tâm Hồn Tự Do & Khám Phá',
    keywords: 'Phóng khoáng · Thích ứng · Đam mê phiêu lưu',
    personality: 'Bạn yêu tự do, ham thích trải nghiệm mới và luôn tìm kiếm sự phong phú, đa dạng trong cuộc sống.',
    loveStyle: 'Bạn mang đến một mối quan hệ thú vị, không bao giờ nhàm chán. Bạn muốn cùng người yêu đi du lịch, khám phá thế giới và học hỏi điều mới.',
    caution: 'Cảm giác sợ bị gò bó có thể khiến bạn ngại cam kết dài hạn hoặc nhanh cảm thấy chán nản khi bước vào giai đoạn bình lặng.',
    growthAdvice: 'Khám phá chiều sâu của một tình cảm gắn kết cũng là một chuyến phiêu lưu kỳ diệu; tìm thấy tự do ngay trong sự bình yên bên nhau.'
  },
  6: {
    title: 'Trái Tim Nuôi Dưỡng & Ấm Áp',
    keywords: 'Gia đình · Bao dung · Chăm sóc',
    personality: 'Bạn có tấm lòng ấm áp bẩm sinh, luôn hướng về tổ ấm và sẵn lòng hy sinh để người thân yêu được hạnh phúc.',
    loveStyle: 'Bạn yêu hết mình, chăm chút cho từng bữa ăn, góc nhà và mong muốn tạo dựng một không gian an toàn trọn vẹn cho cả hai.',
    caution: 'Dễ có xu hướng kiểm soát vì muốn tốt cho người khác hoặc quên mất việc chăm sóc chính mình. Đừng ôm đồm mọi việc.',
    growthAdvice: 'Cho phép đối phương được tự do phạm sai lầm và tự lớn lên; tình yêu đẹp nhất khi có sự tôn trọng khoảng không gian cá nhân.'
  },
  7: {
    title: 'Người Chiêm Nghiệm & Trực Giác',
    keywords: 'Sâu sắc · Trực giác · Tìm kiếm chân lý',
    personality: 'Bạn có nội tâm phong phú, thích chiêm nghiệm và luôn tìm kiếm ý nghĩa sâu xa đằng sau mọi hiện tượng trong cuộc sống.',
    loveStyle: 'Bạn cần một sự kết nối tâm hồn sâu sắc chứ không chỉ là sự thu hút ngoại hình. Bạn trân trọng những buổi trò chuyện thâu đêm về cuộc đời.',
    caution: 'Đôi khi quá khép kín hoặc dựng lên bức tường phòng vệ khiến người ấy khó chạm tới trái tim bạn. Cần mở lòng nhiều hơn.',
    growthAdvice: 'Hạ bớt sự phân tích lý trí khi ở bên người thương; tình yêu đôi khi chỉ cần cảm nhận bằng sự rung động giản dị của con tim.'
  },
  8: {
    title: 'Bản Lĩnh Kiến Tạo & Ý Chí',
    keywords: 'Quyết đoán · Thành công · Nội lực mạnh mẽ',
    personality: 'Bạn có ý chí kiên định, biết sắp xếp mọi việc chu đáo và luôn bền bỉ theo đuổi điều mình đặt ra, cả trong công việc lẫn tình cảm.',
    loveStyle: 'Bạn hào phóng, chu đáo và muốn bảo đảm cuộc sống đầy đủ, tiện nghi nhất cho người mình yêu. Bạn trung thành và thẳng thắn.',
    caution: 'Dễ mang áp lực công việc vào tình cảm hoặc vô thức xem mối quan hệ như một dự án cần điều hành. Cần sự cân bằng công việc - tình cảm.',
    growthAdvice: 'Rời bỏ vai trò lãnh đạo khi về với người thương; để mình được dịu lại, lắng nghe và nhận sự chăm sóc ngọt ngào từ đối phương.'
  },
  9: {
    title: 'Tâm Hồn Nhân Ái & Trắc Ẩn',
    keywords: 'Bao dung · Trắc ẩn · Lý tưởng cao đẹp',
    personality: 'Bạn sở hữu trái tim rộng mở, giàu lòng nhân ái và luôn muốn cống hiến cho những giá trị tốt đẹp của cộng đồng.',
    loveStyle: 'Bạn yêu bằng sự thấu hiểu bao la, sẵn sàng tha thứ và luôn muốn truyền cảm hứng để người mình yêu phát triển phiên bản tốt nhất.',
    caution: 'Đôi khi quá mơ mộng hoặc đặt kỳ vọng quá cao vào đối phương khiến bạn dễ thất vọng. Hãy yêu con người thật của họ.',
    growthAdvice: 'Tập trung vào hiện tại và những niềm vui nhỏ nhặt thường ngày thay vì chỉ theo đuổi những lý tưởng xa xôi.'
  },
  11: {
    title: 'Người Dẫn Lối Trực Giác Tinh Tế (Master 11)',
    keywords: 'Trực giác bậc thầy · Thấu cảm · Ánh sáng tâm hồn',
    personality: 'Bạn sở hữu trực giác nhạy bén phi thường và khả năng thấu hiểu tâm lý người khác chỉ qua một ánh nhìn.',
    loveStyle: 'Tình yêu của bạn mang tính kết nối tâm linh sâu sắc, truyền cảm hứng và giúp người đồng hành nhìn thấy vẻ đẹp chân thật của họ.',
    caution: 'Rất dễ bị quá tải cảm xúc do hấp thu năng lượng từ môi trường. Cần rèn luyện cách bảo vệ năng lượng cá nhân.',
    growthAdvice: 'Giữ đôi chân chạm đất qua những hoạt động thực tế; sự bình yên của bạn sẽ là ngọn hải đăng cho người ấy.'
  },
  22: {
    title: 'Nhà Kiến Tạo Giấc Mơ Lớn (Master 22)',
    keywords: 'Tầm nhìn vĩ đại · Hiện thực hóa · Trách nhiệm lớn',
    personality: 'Bạn kết hợp giữa trực giác sâu sắc của số 11 và tính thực tế kiên cố của số 4, có năng lực biến những giấc mơ lớn thành hiện thực.',
    loveStyle: 'Bạn muốn cùng người yêu xây dựng một tương lai vững chãi, chia sẻ những mục tiêu lớn và là chỗ dựa không thể lay chuyển.',
    caution: 'Áp lực tự đặt ra cho bản thân quá lớn có thể làm giảm đi sự thảnh thơi trong tình cảm. Cần học cách tận hưởng hiện tại.',
    growthAdvice: 'Nhớ rằng những khoảnh khắc giản dị bên nhau quý giá không kém những thành tựu lớn; hãy cho phép mình được nghỉ ngơi.'
  },
  33: {
    title: 'Bậc Thầy Chữa Lành & Yêu Thương (Master 33)',
    keywords: 'Vị tha vô điều kiện · Chữa lành · Nuôi dưỡng chân tâm',
    personality: 'Bạn mang năng lượng đỉnh cao của tình yêu thương thuần khiết, lòng trắc ẩn và sự quan tâm sâu sắc đến mọi người.',
    loveStyle: 'Bạn yêu thương vô điều kiện, luôn tìm cách nâng đỡ, chữa lành và mang lại sự an lành tuyệt đối cho người bên cạnh.',
    caution: 'Dễ quên mất nhu cầu của chính mình vì quá lo cho người khác. Cần giữ ranh giới để không bị kiệt sức cảm xúc.',
    growthAdvice: 'Tự chăm sóc bản thân với cùng sự dịu dàng mà bạn dành cho người khác; một trái tim no đủ mới có thể trao đi dài lâu.'
  }
};

export const SYNERGY_DATA: Record<number, {
  title: string;
  description: string;
  strengths: string;
  frictionPoints: string;
  communicationTip: string;
  dateSuggestion: string;
}> = {
  1: {
    title: 'Năng Lượng Tiên Phong & Khởi Sắc',
    description: 'Hai bạn cùng nhau tạo nên một cặp đôi mạnh mẽ, độc lập và luôn truyền cảm hứng để đối phương tiến về phía trước.',
    strengths: 'Động lực phát triển lớn, tôn trọng sự nghiệp và mục tiêu riêng của nhau, cùng nhau chinh phục những đỉnh cao mới.',
    frictionPoints: 'Hai cái tôi lớn có thể va chạm khi cùng muốn giành quyền quyết định hoặc thiếu sự nhường nhịn.',
    communicationTip: 'Thay phiên nhau dẫn dắt trong các lĩnh vực khác nhau; khi có bất đồng, chọn thỏa hiệp thay vì thắng thua.',
    dateSuggestion: 'Cùng tham gia một thử thách thể thao, leo núi nhân tạo hoặc cùng lên kế hoạch cho một chuyến đi ngắn cuối tuần.'
  },
  2: {
    title: 'Hòa Hợp Êm Dịu & Thấu Cảm',
    description: 'Mối quan hệ tràn ngập sự ngọt ngào, tinh tế và thấu cảm. Hai bạn như dòng nước mát lành xoa dịu tâm hồn nhau.',
    strengths: 'Khả năng lắng nghe sâu sắc, ít khi xảy ra cãi vã lớn, sự quan tâm chu đáo đến từng chi tiết nhỏ.',
    frictionPoints: 'Đôi khi cả hai cùng né tránh nói thẳng về vấn đề nhạy cảm, khiến khúc mắc nhỏ âm ỉ tích tụ.',
    communicationTip: 'Tạo một không gian an toàn hàng tuần để cả hai thoải mái nói ra những băn khoăn mà không sợ làm tổn thương đối phương.',
    dateSuggestion: 'Một buổi tối nấu ăn tại nhà dưới ánh nến, nghe nhạc jazz êm dịu hoặc dạo bộ công viên yên tĩnh.'
  },
  3: {
    title: 'Niềm Vui Rực Rỡ & Tiếng Cười',
    description: 'Một tình yêu ngập tràn tiếng cười, năng lượng tích cực và sự hài hước. Ở bên nhau, hai bạn luôn tìm thấy niềm vui trong từng khoảnh khắc.',
    strengths: 'Giao tiếp cởi mở, không khí vui tươi, dễ dàng làm lành sau những tranh cãi nhờ sự dí dỏm.',
    frictionPoints: 'Dễ lơ là những cuộc trò chuyện nghiêm túc về cảm xúc và mong muốn của nhau vì quá mải mê tận hưởng niềm vui trước mắt.',
    communicationTip: 'Lên lịch cụ thể cho những việc nghiêm túc, giữ sự kiên nhẫn khi bàn về những cam kết thực tế.',
    dateSuggestion: 'Đi xem kịch hài, hòa nhạc ngoài trời, ghé thăm triển lãm nghệ thuật hoặc khám phá quán cà phê phong cách mới.'
  },
  4: {
    title: 'Vững Chắc Như Bàn Thạch & Bình Yên',
    description: 'Mối quan hệ được xây dựng trên sự tin cậy tuyệt đối, tính kỷ luật và cam kết lâu dài. Hai bạn là điểm tựa an toàn nhất của nhau.',
    strengths: 'Lòng trung thành, sự chung thủy, biết giữ lời hứa với nhau và mang lại cho đối phương cảm giác an tâm.',
    frictionPoints: 'Nhịp sống có thể trở nên đơn điệu hoặc quá nguyên tắc, thiếu đi những gia vị lãng mạn bất ngờ.',
    communicationTip: 'Đừng ngại thử những điều chưa từng làm; hãy cho phép sự lãng mạn ngẫu hứng len lỏi vào lịch trình thường nhật.',
    dateSuggestion: 'Cùng tham gia một workshop làm gốm, trồng cây sân thượng hoặc thưởng thức bữa tối tại một nhà hàng có phong cách cổ điển.'
  },
  5: {
    title: 'Chuyến Phiêu Lưu Tự Do & Phóng Khoáng',
    description: 'Hai bạn cùng chia sẻ niềm đam mê khám phá thế giới, thích những trải nghiệm mới lạ và tôn trọng sự tự do của nhau.',
    strengths: 'Không bao giờ nhàm chán, khả năng thích ứng tuyệt vời, cùng nhau mở rộng thế giới quan và trải nghiệm.',
    frictionPoints: 'Khó khăn trong việc ổn định cuộc sống hoặc thiết lập những thói quen gia đình cố định.',
    communicationTip: 'Xây dựng những điểm neo chung (những giá trị cốt lõi không đổi) giữa muôn vàn chuyến đi và sự thay đổi.',
    dateSuggestion: 'Một chuyến phượt ngẫu hứng cuối tuần, cắm trại ngắm sao hoặc thử nghiệm những món ăn đường phố độc lạ.'
  },
  6: {
    title: 'Tổ Ấm Nồng Ấm & Sự Gắn Kết',
    description: 'Một sự hòa hợp hoàn hảo hướng về mái ấm, sự chăm sóc và tình yêu thương gia đình vô điều kiện.',
    strengths: 'Cực kỳ chu đáo, yêu thương sâu sắc, luôn đặt người mình yêu và gia đình lên vị trí ưu tiên hàng đầu.',
    frictionPoints: 'Dễ can thiệp quá sâu vào cuộc sống của nhau hoặc kỳ vọng đối phương phải đáp lại đúng mức chăm sóc.',
    communicationTip: 'Nhớ rằng yêu thương đôi khi là cho nhau khoảng thở; đừng để sự quan tâm biến thành áp lực vô hình.',
    dateSuggestion: 'Cùng trang trí lại góc nhỏ trong nhà, làm bánh cùng nhau hoặc tổ chức một buổi dã ngoại ấm cúng.'
  },
  7: {
    title: 'Tâm Hồn Tri Kỷ & Chiêm Nghiệm Sâu Sắc',
    description: 'Sự kết nối vượt trên những điều bình thường; hai bạn hiểu nhau qua từng ánh mắt và chia sẻ những suy nghĩ sâu kín nhất.',
    strengths: 'Sự đồng điệu về trí tuệ và tinh thần, tôn trọng không gian riêng tư của nhau, ít bị ảnh hưởng bởi thị phi bên ngoài.',
    frictionPoints: 'Có những giai đoạn cả hai cùng thu mình vào thế giới riêng khiến khoảng cách vô tình xuất hiện.',
    communicationTip: 'Dù yên lặng bên nhau rất thoải mái, đừng quên nói ra những lời ngọt ngào và chia sẻ cảm xúc cụ thể.',
    dateSuggestion: 'Ghé thăm một hiệu sách cổ, thưởng thức trà đạo lắng đọng hoặc cùng ngắm hoàng hôn bên bờ sông Sài Gòn.'
  },
  8: {
    title: 'Sức Mạnh Đồng Hành & Thành Tựu Vang Dội',
    description: 'Cặp đôi quyền lực cùng chung chí hướng, hỗ trợ đắc lực cho sự nghiệp và cuộc sống của nhau để cùng gặt hái thành công.',
    strengths: 'Nội lực to lớn, sự quyết đoán, luôn là chỗ dựa vững vàng và biết che chở, bảo bọc người mình thương.',
    frictionPoints: 'Áp lực công việc hoặc sự cạnh tranh ngầm có thể làm phai nhạt cảm xúc lãng mạn mềm mại.',
    communicationTip: 'Đặt ra quy tắc không bàn công việc sau 9 giờ tối; giữ cho phòng ngủ là nơi chỉ có sự dịu dàng và yêu thương.',
    dateSuggestion: 'Thưởng thức bữa tối fine dining sang trọng tại tầng cao ngắm nhìn toàn cảnh thành phố lung linh ánh đèn.'
  },
  9: {
    title: 'Tình Yêu Bao Dung & Lý Tưởng Cao Đẹp',
    description: 'Một mối quan hệ được thắp sáng bởi lòng nhân ái, sự bao dung và mong muốn cùng nhau lan tỏa điều tốt đẹp cho cuộc đời.',
    strengths: 'Sự vị tha lớn lao, không câu nệ tiểu tiết, truyền cảm hứng sống tích cực và nâng đỡ nhau cùng tiến bộ.',
    frictionPoints: 'Có thể mải mê với những dự định lớn bên ngoài mà quên chăm chút cho những nhu cầu tình cảm đời thường.',
    communicationTip: 'Bắt đầu từ việc chăm sóc tốt mối quan hệ của chính mình trước khi lo toan cho cả thế giới xung quanh.',
    dateSuggestion: 'Cùng tham gia một hoạt động thiện nguyện, thăm trại cứu hộ thú cưng hoặc cùng xem một bộ phim tài liệu nhân văn.'
  },
  11: {
    title: 'Thấu Cảm Trực Giác Kỳ Diệu (Master 11)',
    description: 'Mối liên kết tâm linh hiếm có; hai bạn dường như đọc được suy nghĩ và cảm nhận được từng nhịp đập cảm xúc của nhau.',
    strengths: 'Sự thấu cảm ở mức độ sâu sắc nhất, khả năng xoa dịu những vết thương lòng của nhau một cách kỳ diệu.',
    frictionPoints: 'Cực kỳ nhạy cảm với năng lượng tiêu cực; một cơn giận nhỏ cũng có thể tạo nên dư chấn cảm xúc lớn.',
    communicationTip: 'Thường xuyên thanh lọc không gian sống và cùng thực hành những phút tĩnh tâm để giữ năng lượng trong trẻo.',
    dateSuggestion: 'Một buổi trị liệu chuông xoay, tập yoga đôi hoặc cùng dạo bước trong rừng cây xanh mát.'
  },
  22: {
    title: 'Kiến Tạo Đế Chế Hạnh Phúc (Master 22)',
    description: 'Sự kết hợp hoàn hảo giữa tầm nhìn vĩ đại và năng lực thực thi bền bỉ. Hai bạn có thể cùng nhau xây dựng bất cứ điều gì.',
    strengths: 'Độ bền vững tuyệt đối, biến ước mơ thành hiện thực, tạo ra giá trị trường tồn cho thế hệ tương lai.',
    frictionPoints: 'Trách nhiệm quá lớn có thể khiến cả hai quên mất việc tận hưởng sự ngọt ngào của tình yêu thời thanh xuân.',
    communicationTip: 'Luôn nhắc nhở nhau lý do hai bạn đã yêu nhau từ những ngày đầu giản dị nhất.',
    dateSuggestion: 'Cùng nhau vẽ nên sơ đồ ngôi nhà mơ ước tương lai hoặc đi du lịch đến một vùng đất lịch sử lâu đời.'
  }
};

export function calculateLifePath(birthDateStr: string): LifePathResult | null {
  const validation = validateBirthDate(birthDateStr);
  if (!validation.valid || !validation.parsed) return null;

  const { day, month, year, displayDate } = validation.parsed;
  const yearStr = String(year);
  const yearDigits = [...yearStr].map(Number).reduce((a, b) => a + b, 0);

  const monthReduced = reduceNumber(month, false);
  const dayReduced = reduceNumber(day, false);
  const yearReduced = reduceNumber(yearDigits, false);

  const sum = monthReduced.value + dayReduced.value + yearReduced.value;
  const finalResult = reduceNumber(sum, true);

  const trace: string[] = [
    `Ngày sinh: ${displayDate}`,
    `Tháng sinh (${month}) → ${monthReduced.value}`,
    `Ngày sinh (${day}) → ${dayReduced.value}`,
    `Năm sinh (${yearStr} = ${yearStr.split('').join(' + ')} = ${yearDigits}) → ${yearReduced.value}`,
    `Tổng 3 phần: ${monthReduced.value} + ${dayReduced.value} + ${yearReduced.value} = ${sum}`,
    ...finalResult.steps.slice(1).map((s) => `Rút gọn: ${s}`)
  ];

  const dayStepText =
    day <= 9
      ? `${day} (giữ nguyên số đơn)`
      : `${day} → ${dayReduced.steps.slice(1).join(' → ') || dayReduced.value}`;
  const monthStepText =
    month <= 9
      ? `${month} (giữ nguyên số đơn)`
      : `${month} → ${monthReduced.steps.slice(1).join(' → ') || monthReduced.value}`;
  const yearStepText = `${yearStr} → ${[...yearStr].join(' + ')} = ${yearDigits}${
    yearReduced.steps.length > 1 ? ` → ${yearReduced.steps.slice(1).join(' → ')}` : ''
  }`;

  const isMaster = MASTER_NUMBERS.has(finalResult.value);
  let masterNote: string | undefined;
  if (finalResult.value === 11) {
    masterNote =
      'Số 11 là Master Number (Trực Giác Bậc Thầy), tượng trưng cho sự thấu cảm tâm linh và năng lượng nhạy bén đặc biệt. Trong thần số học Pythagoras, số này được giữ nguyên không rút gọn thành 2.';
  } else if (finalResult.value === 22) {
    masterNote =
      'Số 22 là Master Number (Kiến Tạo Bậc Thầy), kết hợp trực giác của 11 và tính thực tế của 4. Trong thần số học Pythagoras, số này được giữ nguyên không rút gọn thành 4.';
  } else if (finalResult.value === 33) {
    masterNote =
      'Số 33 là Master Number (Chữa Lành & Trắc Ẩn), mang tần số yêu thương vị tha vô điều kiện. Trong thần số học Pythagoras, số này được giữ nguyên không rút gọn thành 6.';
  }

  let reductionText = '';
  if (isMaster) {
    reductionText = `Tổng là ${finalResult.value} — Con Số Bậc Thầy (Master Number), được giữ nguyên.`;
  } else if (sum === finalResult.value) {
    reductionText = `Tổng là ${sum} (số đơn từ 1 đến 9), giữ nguyên làm con số chủ đạo.`;
  } else {
    reductionText = `Rút gọn: ${finalResult.steps.slice(1).join(' → ')} → Con số chủ đạo: ${finalResult.value}`;
  }

  const breakdown: SingleCalculationBreakdown = {
    displayDate,
    day,
    month,
    year,
    dayReduced: dayReduced.value,
    dayStepText,
    monthReduced: monthReduced.value,
    monthStepText,
    yearReduced: yearReduced.value,
    yearStepText,
    sumFormula: `${monthReduced.value} (tháng) + ${dayReduced.value} (ngày) + ${yearReduced.value} (năm) = ${sum}`,
    sumValue: sum,
    reductionText,
    finalValue: finalResult.value,
    isMasterNumber: isMaster,
    masterNote
  };

  const data = LIFE_PATH_DATA[finalResult.value] || LIFE_PATH_DATA[9];

  return {
    value: finalResult.value,
    isMasterNumber: isMaster,
    rawDate: displayDate,
    trace,
    breakdown,
    title: data.title,
    keywords: data.keywords,
    personality: data.personality,
    loveStyle: data.loveStyle,
    caution: data.caution,
    growthAdvice: data.growthAdvice
  };
}

export function calculateCoupleCompatibility(
  dob1: string,
  dob2: string
): CoupleCompatibilityResult | null {
  const lp1 = calculateLifePath(dob1);
  const lp2 = calculateLifePath(dob2);

  if (!lp1 || !lp2) return null;

  const combinedSum = lp1.value + lp2.value;
  const synergy = reduceNumber(combinedSum, true);

  const synergyTrace: string[] = [
    `Số chủ đạo bạn: ${lp1.value}`,
    `Số chủ đạo người ấy: ${lp2.value}`,
    `Tổng liên kết: ${lp1.value} + ${lp2.value} = ${combinedSum}`,
    ...synergy.steps.slice(1).map((s) => `Rút gọn liên kết: ${s}`)
  ];

  const isMasterSynergy = MASTER_NUMBERS.has(synergy.value);
  let coupleMasterNote: string | undefined;
  if (synergy.value === 11) {
    coupleMasterNote =
      'Số 11 là Con Số Hòa Hợp Bậc Thầy (Master Synergy), biểu hiện sự thấu cảm trực giác và gắn kết tâm hồn sâu sắc giữa hai người.';
  } else if (synergy.value === 22) {
    coupleMasterNote =
      'Số 22 là Con Số Hòa Hợp Bậc Thầy (Master Synergy), biểu hiện năng lực cùng nhau kiến tạo tương lai vững chãi và lâu dài.';
  }

  let coupleReductionText = '';
  if (isMasterSynergy) {
    coupleReductionText = `Tổng liên kết là ${synergy.value} — Con Số Hòa Hợp Bậc Thầy (Master Synergy), được giữ nguyên.`;
  } else if (combinedSum === synergy.value) {
    coupleReductionText = `Tổng liên kết là ${combinedSum} (số đơn), giữ nguyên làm con số gắn kết.`;
  } else {
    coupleReductionText = `Rút gọn: ${synergy.steps.slice(1).join(' → ')} → Con số gắn kết: ${synergy.value}`;
  }

  const synergyBreakdown: CoupleCalculationBreakdown = {
    person1Date: lp1.rawDate,
    person1Number: lp1.value,
    person1Title: lp1.title,
    person2Date: lp2.rawDate,
    person2Number: lp2.value,
    person2Title: lp2.title,
    sumFormula: `${lp1.value} (bạn) + ${lp2.value} (người ấy) = ${combinedSum}`,
    combinedSum,
    reductionText: coupleReductionText,
    finalSynergy: synergy.value,
    isMasterSynergy,
    masterNote: coupleMasterNote
  };

  const data =
    SYNERGY_DATA[synergy.value] ||
    SYNERGY_DATA[Math.min(9, Math.max(1, synergy.value))] ||
    SYNERGY_DATA[6];

  return {
    person1: lp1,
    person2: lp2,
    synergyNumber: synergy.value,
    isMasterSynergy,
    synergyTrace,
    synergyBreakdown,
    synergyTitle: data.title,
    synergyDescription: data.description,
    strengths: data.strengths,
    frictionPoints: data.frictionPoints,
    communicationTip: data.communicationTip,
    dateSuggestion: data.dateSuggestion
  };
}
