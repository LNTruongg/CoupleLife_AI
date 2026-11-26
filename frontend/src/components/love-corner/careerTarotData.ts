/**
 * CAREER TAROT DATA & SPREAD CONFIGURATIONS
 * 100% Việt hóa đầy đủ 78 lá bài Rider-Waite (22 Ẩn Chính + 56 Ẩn Phụ)
 * Bám sát ngữ cảnh sự nghiệp, công việc, tài chính và định hướng phát triển bản thân.
 */

export interface CareerTarotCard {
  id: string;
  number: number;
  name: string;
  englishName: string;
  image: string;
  arcana: 'major' | 'minor';
  suit?: 'wands' | 'cups' | 'swords' | 'pentacles' | null;
  element?: string | null;
  zodiac?: string | null;
  keywordsUpright: string[];
  keywordsReversed: string[];
  meaningUpright: string;
  meaningReversed: string;
  careerUpright: string;
  careerReversed: string;
  careerAdvice: string;
  reflectionQuestion: string;
  yesNo?: string;
  yesNoReversed?: string;
}

export type CareerSpreadType = 'single' | 'three' | 'pentagram' | 'celtic-cross';

export interface CareerSpreadPosition {
  id: string;
  label: string;
  description: string;
  rotation?: number;
}

export interface CareerSpreadConfig {
  id: CareerSpreadType;
  name: string;
  label: string;
  cardCount: number;
  description: string;
  positions: CareerSpreadPosition[];
}

export const CAREER_SPREADS: CareerSpreadConfig[] = [
  {
    id: 'single',
    name: '1 Lá Bài - Định Hướng Hôm Nay',
    label: '1 Lá · Nhịp điệu công việc',
    cardCount: 1,
    description: 'Rút một lá bài để nhận thông điệp, lời khuyên và góc nhìn nhanh cho ngày làm việc.',
    positions: [
      {
        id: 'daily',
        label: 'Thông điệp sự nghiệp hôm nay',
        description: 'Năng lượng chủ đạo và lời khuyên then chốt cho công việc của bạn'
      }
    ]
  },
  {
    id: 'three',
    name: '3 Lá Bài - Quá Khứ, Hiện Tại & Tương Lai',
    label: '3 Lá · Dòng thời gian nghề nghiệp',
    cardCount: 3,
    description: 'Khám phá nền tảng vừa qua, thực tại đang đối mặt và xu hướng phát triển sự nghiệp sắp tới.',
    positions: [
      { id: 'past', label: '1. Quá khứ', description: 'Nền tảng, kinh nghiệm và nguyên nhân định hình tình thế hiện tại' },
      { id: 'present', label: '2. Hiện tại', description: 'Vị thế, cơ hội và thách thức thực tế bạn đang đối mặt' },
      { id: 'future', label: '3. Tương lai', description: 'Triển vọng, kết quả khả thi và hướng chuyển biến tiếp theo' }
    ]
  },
  {
    id: 'pentagram',
    name: 'Trải Bài Ngũ Giác (Pentagram)',
    label: '5 Lá · Dòng chảy năng lượng',
    cardCount: 5,
    description: 'Năm yếu tố cốt lõi trong sự nghiệp: Tinh thần, Ý chí, Tài chính thực tế, Mối quan hệ và Kế hoạch chiến lược.',
    positions: [
      { id: 'spirit', label: '1. Sứ mệnh (Spirit)', description: 'Mục tiêu tối thượng và ngọn lửa đam mê dài hạn' },
      { id: 'fire', label: '2. Ý chí (Fire)', description: 'Năng lượng hành động, sự quyết tâm và động lực bứt phá' },
      { id: 'earth', label: '3. Thực tế vật chất (Earth)', description: 'Tài chính, thu nhập, nguồn lực và cơ hội vật chất cụ thể' },
      { id: 'water', label: '4. Mối quan hệ (Water)', description: 'Trực giác và sự hòa hợp với sếp, đồng nghiệp hoặc đối tác' },
      { id: 'air', label: '5. Chiến lược (Air)', description: 'Tư duy logic, kế hoạch chi tiết và kỹ năng cần rèn giũa' }
    ]
  },
  {
    id: 'celtic-cross',
    name: 'Chữ Thập Celtic (Celtic Cross)',
    label: '10 Lá · Phân tích sự nghiệp toàn diện',
    cardCount: 10,
    description: 'Trải bài kinh điển và chi tiết nhất: phân tích mọi khía cạnh nội tâm lẫn môi trường bên ngoài.',
    positions: [
      { id: 'situation', label: '1. Trọng tâm', description: 'Tình thế cốt lõi của công việc hiện tại' },
      { id: 'obstacle', label: '2. Thử thách', description: 'Yếu tố đang cản trở hoặc đòi hỏi bạn phải vượt qua', rotation: 90 },
      { id: 'shadow', label: '3. Gốc rễ tiềm ẩn', description: 'Nguyên nhân sâu xa hoặc yếu tố bạn chưa chú ý đến' },
      { id: 'past', label: '4. Quá khứ gần', description: 'Sự kiện hoặc dự án vừa khép lại ảnh hưởng đến hiện tại' },
      { id: 'higher_self', label: '5. Hoài bão cao nhất', description: 'Kỳ vọng, tiềm năng hoặc vị trí bạn đang hướng đến' },
      { id: 'future', label: '6. Tương lai gần', description: 'Diễn biến công việc sẽ sớm xuất hiện trong thời gian tới' },
      { id: 'self', label: '7. Nội lực & Thái độ', description: 'Cách bạn nhìn nhận năng lực và vai trò của chính mình' },
      { id: 'environment', label: '8. Môi trường công sở', description: 'Ảnh hưởng từ đồng nghiệp, cấp trên và xu thế thị trường' },
      { id: 'hopes_fears', label: '9. Kỳ vọng & Nỗi e ngại', description: 'Tâm lý thầm kín, băn khoăn rủi ro của bạn' },
      { id: 'outcome', label: '10. Kết quả tổng thể', description: 'Đích đến khả dĩ nhất nếu tiếp tục theo quỹ đạo này' }
    ]
  }
];

export const CAREER_CARD_BACK = '/cards/CardBack.png';

export const CAREER_TAROT_DECK: CareerTarotCard[] = [
  {
    "id": "card_00",
    "number": 0,
    "name": "Kẻ Khờ",
    "englishName": "The Fool",
    "image": "/cards/00-TheFool.png",
    "arcana": "major",
    "suit": null,
    "element": "Air",
    "zodiac": "Aquarius",
    "keywordsUpright": [
      "Khởi đầu mới",
      "Dám dấn thân",
      "Tiềm năng vô hạn",
      "Học hỏi từ thực tế"
    ],
    "keywordsReversed": [
      "Thiếu chuẩn bị",
      "Do dự quá mức",
      "Rủi ro bộc phát",
      "Chưa đúng thời điểm"
    ],
    "meaningUpright": "Một hành trình mới mở ra trước mắt. Bạn đang tràn đầy nhiệt huyết và tinh thần sẵn sàng đón nhận những trải nghiệm chưa từng có.",
    "meaningReversed": "Sự do dự hoặc hành động vội vàng thiếu kế hoạch có thể khiến bạn bước hụt. Cần thận trọng cân nhắc trước khi tiến bước.",
    "careerUpright": "Thời điểm lý tưởng để bắt đầu một dự án mới, chuyển hướng nghề nghiệp hoặc bước vào một lĩnh vực chưa từng thử sức. Hãy tin vào khả năng học hỏi và thích nghi của chính mình.",
    "careerReversed": "Cẩn trọng trước những quyết định nghề nghiệp bốc đồng hoặc đầu tư thiếu cơ sở. Đừng nhảy việc chỉ vì cảm xúc nhất thời mà hãy chuẩn bị kỹ năng nền tảng vững vàng.",
    "careerAdvice": "Hãy đón nhận cơ hội mới với tâm thế cởi mở, nhưng đừng quên chuẩn bị sẵn sàng cho những thử thách đầu tiên.",
    "reflectionQuestion": "Nếu gạt bỏ nỗi sợ thất bại, bước đi nghề nghiệp đầu tiên mà bạn muốn thực hiện ngay lúc này là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_01",
    "number": 1,
    "name": "Nhà Ảo Thuật",
    "englishName": "The Magician",
    "image": "/cards/01-TheMagician.png",
    "arcana": "major",
    "suit": null,
    "element": "Air",
    "zodiac": "Gemini",
    "keywordsUpright": [
      "Làm chủ kỹ năng",
      "Hiện thực hóa mục tiêu",
      "Ý chí mạnh mẽ",
      "Sáng tạo vượt trội"
    ],
    "keywordsReversed": [
      "Chưa khai phóng tiềm năng",
      "Thiếu định hướng",
      "Phân tán năng lượng",
      "Tự ti về năng lực"
    ],
    "meaningUpright": "Bạn đang sở hữu mọi công cụ và nguồn lực cần thiết để biến ý tưởng thành hiện thực.",
    "meaningReversed": "Tài năng có sẵn nhưng chưa được áp dụng đúng cách hoặc bạn đang thiếu sự tập trung vào mục tiêu then chốt.",
    "careerUpright": "Bạn có đầy đủ chuyên môn, sự nhạy bén và nguồn lực để chủ động dẫn dắt công việc. Đây là thời kỳ bạn dễ dàng gây ấn tượng với cấp trên hoặc phát triển sản phẩm đột phá.",
    "careerReversed": "Tránh ôm đồm quá nhiều dự án cùng lúc khiến năng lượng bị phân tán. Hãy tập trung mài giũa thế mạnh cốt lõi và hoàn thành dứt điểm từng mục tiêu.",
    "careerAdvice": "Chủ động đề xuất giải pháp và thể hiện năng lực chuyên môn; cơ hội đang nằm trong tay bạn.",
    "reflectionQuestion": "Kỹ năng hoặc thế mạnh nổi trội nhất nào của bạn có thể tạo nên bước đột phá cho công việc hiện nay?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_02",
    "number": 2,
    "name": "Nữ Tư Tế",
    "englishName": "The High Priestess",
    "image": "/cards/02-TheHighPriestess.png",
    "arcana": "major",
    "suit": null,
    "element": "Water",
    "zodiac": "Cancer",
    "keywordsUpright": [
      "Trực giác nghề nghiệp",
      "Nghiên cứu chuyên sâu",
      "Bình tĩnh quan sát",
      "Tri thức thầm lặng"
    ],
    "keywordsReversed": [
      "Bỏ qua linh cảm",
      "Thiếu thông tin",
      "Thông tin nhiễu loạn",
      "Quyết định vội vã"
    ],
    "meaningUpright": "Sự tĩnh lặng và khả năng quan sát sắc sảo sẽ giúp bạn nhìn thấu bản chất vấn đề đằng sau vẻ bề ngoài.",
    "meaningReversed": "Bạn đang để những ồn ào xung quanh lấn át trực giác hoặc đang hành động dựa trên những phỏng đoán chưa được kiểm chứng.",
    "careerUpright": "Rất thuận lợi cho việc nghiên cứu, học tập nâng cao kỹ năng hoặc lập kế hoạch chiến lược. Trực giác sẽ mách bảo bạn biết thời điểm nào nên hành động và lúc nào nên chờ đợi.",
    "careerReversed": "Đừng vội vàng ký kết hợp đồng hay đưa ra quyết định chuyển việc khi các điều khoản còn mơ hồ. Hãy tìm hiểu kỹ văn hóa công ty và bản chất công việc.",
    "careerAdvice": "Dành thời gian đào sâu nghiên cứu và lắng nghe cảm nhận nội tại trước khi đưa ra lựa chọn quan trọng.",
    "reflectionQuestion": "Có điều gì trong môi trường làm việc hiện tại mà trực giác đang nhắc nhở bạn cần quan sát kỹ hơn?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_03",
    "number": 3,
    "name": "Hoàng Hậu",
    "englishName": "The Empress",
    "image": "/cards/03-TheEmpress.png",
    "arcana": "major",
    "suit": null,
    "element": "Earth",
    "zodiac": "Taurus",
    "keywordsUpright": [
      "Sự phát triển trù phú",
      "Môi trường nuôi dưỡng",
      "Sáng tạo dồi dào",
      "Thu hoạch thành quả"
    ],
    "keywordsReversed": [
      "Bế tắc ý tưởng",
      "Mệt mỏi kiệt sức",
      "Môi trường ngột ngạt",
      "Thiếu chăm sóc bản thân"
    ],
    "meaningUpright": "Một giai đoạn bội thu và phát triển tự nhiên đang nở hoa từ những nỗ lực bạn đã gieo trồng bấy lâu.",
    "meaningReversed": "Sự cạn kiệt năng lượng hoặc áp lực công việc quá tải đang cản trở dòng chảy sáng tạo của bạn.",
    "careerUpright": "Công việc và tài chính đang bước vào giai đoạn tăng trưởng tốt. Các dự án kinh doanh, thiết kế hoặc hợp tác đội nhóm sẽ mang lại kết quả ngọt ngào và sự công nhận xứng đáng.",
    "careerReversed": "Hãy cân bằng lại nhịp sống và công việc. Bạn không thể cống hiến hết mình nếu bản thân đang kiệt sức về thể chất lẫn tinh thần.",
    "careerAdvice": "Tạo dựng môi trường làm việc truyền cảm hứng và chăm sóc sức khỏe để duy trì hiệu suất bền vững.",
    "reflectionQuestion": "Thành quả nghề nghiệp nào gần đây chứng minh năng lực của bạn xứng đáng nhận được nhiều đãi ngộ hơn?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_04",
    "number": 4,
    "name": "Hoàng Đế",
    "englishName": "The Emperor",
    "image": "/cards/04-TheEmperor.png",
    "arcana": "major",
    "suit": null,
    "element": "Fire",
    "zodiac": "Aries",
    "keywordsUpright": [
      "Kỷ luật tổ chức",
      "Năng lực lãnh đạo",
      "Xây dựng hệ thống",
      "Vững vàng vị thế"
    ],
    "keywordsReversed": [
      "Cứng nhắc bảo thủ",
      "Áp lực quyền lực",
      "Thiếu linh hoạt",
      "Xung đột quy trình"
    ],
    "meaningUpright": "Quy củ, trật tự và khả năng kiểm soát sẽ mang lại sự ổn định và vị thế vững chắc cho bạn.",
    "meaningReversed": "Sự áp đặt quá mức hoặc bộ máy vận hành quan liêu có thể tạo ra rào cản vô hình cho sự phát triển.",
    "careerUpright": "Bạn có cơ hội thăng tiến lên vị trí quản lý hoặc khẳng định uy tín chuyên gia. Khả năng thiết lập quy trình làm việc chuẩn mực sẽ mang lại lợi thế cạnh tranh lớn.",
    "careerReversed": "Cần học cách lắng nghe phản hồi từ đồng nghiệp và cấp dưới; sự cứng nhắc có thể gây cản trở hợp tác lâu dài.",
    "careerAdvice": "Thiết lập kế hoạch làm việc rõ ràng, tuân thủ kỷ luật bản thân và quản lý thời gian một cách khoa học.",
    "reflectionQuestion": "Hệ thống quy trình làm việc cá nhân của bạn hiện tại đã đủ tối ưu để chịu tải công việc lớn hơn chưa?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_05",
    "number": 5,
    "name": "Giáo Hoàng",
    "englishName": "The Hierophant",
    "image": "/cards/05-TheHierophant.png",
    "arcana": "major",
    "suit": null,
    "element": "Earth",
    "zodiac": "Taurus",
    "keywordsUpright": [
      "Học hỏi từ tiền bối",
      "Văn hóa tổ chức",
      "Đạo đức nghề nghiệp",
      "Chứng chỉ & Chuyên môn"
    ],
    "keywordsReversed": [
      "Quy chuẩn lỗi thời",
      "Bị trói buộc định kiến",
      "Thiếu đột phá",
      "Lời khuyên không phù hợp"
    ],
    "meaningUpright": "Sự chỉ dẫn từ những người thầy, mentor giàu kinh nghiệm sẽ giúp bạn đi đúng hướng.",
    "meaningReversed": "Những phương pháp cũ kỹ hoặc tư duy lối mòn không còn phục vụ tốt cho mục tiêu hiện đại của bạn.",
    "careerUpright": "Rất phù hợp để tham gia các khóa đào tạo chuyên sâu, thi chứng chỉ nghề nghiệp hoặc tìm kiếm sự dìu dắt từ các chuyên gia đầu ngành trong công ty.",
    "careerReversed": "Đừng ngần ngại thách thức các phương pháp làm việc rập khuôn nếu bạn thấy có cách làm mới thông minh và hiệu quả hơn.",
    "careerAdvice": "Tìm kiếm một người cố vấn đáng tin cậy hoặc tham gia vào cộng đồng nghề nghiệp uy tín để học hỏi.",
    "reflectionQuestion": "Ai là người có chuyên môn và đạo đức làm việc mà bạn có thể học hỏi nhiều nhất trong giai đoạn này?",
    "yesNo": "maybe",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_06",
    "number": 6,
    "name": "Tình Nhân",
    "englishName": "The Lovers",
    "image": "/cards/06-TheLovers.png",
    "arcana": "major",
    "suit": null,
    "element": "Air",
    "zodiac": "Gemini",
    "keywordsUpright": [
      "Lựa chọn ngã rẽ",
      "Giá trị cốt lõi",
      "Cộng tác ăn ý",
      "Đồng điệu mục tiêu"
    ],
    "keywordsReversed": [
      "Mâu thuẫn giá trị",
      "Bất đồng đối tác",
      "Lựa chọn sai lầm",
      "Mất phương hướng"
    ],
    "meaningUpright": "Bạn đang đứng trước một quyết định quan trọng đòi hỏi phải dung hòa giữa đam mê và giá trị thực tế.",
    "meaningReversed": "Sự thiếu thống nhất về mục tiêu hoặc bất đồng quan điểm trong dự án đang gây khó khăn cho bạn.",
    "careerUpright": "Một ngã rẽ sự nghiệp mở ra: lựa chọn giữa hai công ty, hai dự án hoặc đối tác kinh doanh. Hãy chọn con đường phù hợp nhất với giá trị dài hạn của bản thân.",
    "careerReversed": "Làm rõ vai trò và trách nhiệm trong hợp tác công việc; tránh những thỏa hiệp ngầm gây hiểu lầm về sau.",
    "careerAdvice": "Đưa ra quyết định dựa trên điều bạn thực sự trân trọng và tin tưởng, không chỉ vì lợi ích trước mắt.",
    "reflectionQuestion": "Ngã rẽ công việc nào lúc này thực sự phản ánh đúng đam mê và mục tiêu dài hạn 3-5 năm tới của bạn?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_07",
    "number": 7,
    "name": "Cỗ Xe",
    "englishName": "The Chariot",
    "image": "/cards/07-TheChariot.png",
    "arcana": "major",
    "suit": null,
    "element": "Water",
    "zodiac": "Cancer",
    "keywordsUpright": [
      "Tập trung bứt phá",
      "Vượt qua thử thách",
      "Chiến thắng mục tiêu",
      "Kiểm soát tay lái"
    ],
    "keywordsReversed": [
      "Mất phương hướng",
      "Quá tải áp lực",
      "Cạnh tranh gay gắt",
      "Hành động thiếu kiểm soát"
    ],
    "meaningUpright": "Bằng ý chí kiên định và sự tập trung cao độ, bạn sẽ vượt qua mọi chướng ngại để về đích thành công.",
    "meaningReversed": "Áp lực quá lớn khiến bạn cảm thấy như đang mất quyền kiểm soát tiến độ công việc của mình.",
    "careerUpright": "Dấu hiệu rõ ràng của sự bứt phá nghề nghiệp. Bạn đang tiến thẳng tới mục tiêu lớn: hoàn thành dự án khó, chốt hợp đồng lớn hoặc đạt KPI ấn tượng.",
    "careerReversed": "Hãy hãm phanh lại một chút để kiểm tra động cơ và định vị lại tay lái; vội vàng lúc này dễ dẫn đến sơ suất.",
    "careerAdvice": "Tập trung 100% năng lượng vào mục tiêu quan trọng nhất; gạt bỏ mọi phiền nhiễu không liên quan.",
    "reflectionQuestion": "Mục tiêu then chốt nào trong công việc mà nếu dồn toàn lực hoàn thành sẽ thay đổi hoàn toàn vị thế của bạn?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_08",
    "number": 8,
    "name": "Sức Mạnh",
    "englishName": "Strength",
    "image": "/cards/08-Strength.png",
    "arcana": "major",
    "suit": null,
    "element": "Fire",
    "zodiac": "Leo",
    "keywordsUpright": [
      "Kiên nhẫn bền bỉ",
      "Nội lực vững vàng",
      "Làm chủ cảm xúc",
      "Ngoại giao khéo léo"
    ],
    "keywordsReversed": [
      "Mất tự tin",
      "Căng thẳng bộc phát",
      "Thiếu kiên nhẫn",
      "Nghi ngờ bản thân"
    ],
    "meaningUpright": "Sức mạnh thực sự không đến từ sự cưỡng ép mà đến từ lòng kiên nhẫn, sự bình tĩnh và niềm tin nội tại.",
    "meaningReversed": "Cảm giác kiệt sức hoặc sự tự ti đang khiến bạn nghi ngờ năng lực chuyên môn của chính mình.",
    "careerUpright": "Khả năng xử lý các tình huống phức tạp và giao tiếp ngoại giao khéo léo sẽ giúp bạn chinh phục các đối tác khó tính và quản lý xung đột đội nhóm êm thấm.",
    "careerReversed": "Đừng tự trách móc bản thân khi gặp trục trặc tạm thời. Hãy nhớ lại những thành quả bạn đã từng làm được để lấy lại tự tin.",
    "careerAdvice": "Dùng sự bình tĩnh và thái độ thấu hiểu để xử lý mâu thuẫn trong công việc thay vì đối đầu gay gắt.",
    "reflectionQuestion": "Thách thức công việc nào hiện tại đòi hỏi bạn phải vận dụng sự kiên nhẫn và mềm mỏng hơn là cứng nhắc?",
    "yesNo": "yes",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_09",
    "number": 9,
    "name": "Kẻ Ẩn Dĩ",
    "englishName": "The Hermit",
    "image": "/cards/09-TheHermit.png",
    "arcana": "major",
    "suit": null,
    "element": "Earth",
    "zodiac": "Virgo",
    "keywordsUpright": [
      "Chiêm nghiệm tự thân",
      "Chuyên môn độc lập",
      "Tìm kiếm ý nghĩa",
      "Đào sâu nghiên cứu"
    ],
    "keywordsReversed": [
      "Cô lập quá mức",
      "Lạc lối nghề nghiệp",
      "Ngại hòa nhập",
      "Từ chối học hỏi"
    ],
    "meaningUpright": "Khoảng lặng cần thiết để nhìn nhận lại con đường đã đi và tìm ra ngọn đèn soi sáng cho tương lai.",
    "meaningReversed": "Sự tách biệt quá lâu có thể khiến bạn mất kết nối với nhịp đập thực tế của thị trường hoặc đội nhóm.",
    "careerUpright": "Giai đoạn thích hợp để tự đánh giá năng lực, nghiên cứu độc lập hoặc nâng tầm chuyên môn chuyên sâu. Bạn cần làm rõ điều gì thực sự mang lại ý nghĩa cho sự nghiệp của mình.",
    "careerReversed": "Đừng giấu kín ý tưởng một mình; hãy chủ động kết nối với đồng nghiệp và tìm kiếm sự hỗ trợ khi gặp bế tắc.",
    "careerAdvice": "Dành một khoảng thời gian tĩnh lặng để tái định hình chiến lược sự nghiệp trước khi bước vào chu kỳ mới.",
    "reflectionQuestion": "Nếu nhìn lại cả chặng đường sự nghiệp, bài học lớn nhất mà bạn đã tích lũy được là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_10",
    "number": 10,
    "name": "Vòng Quay Số Phận",
    "englishName": "Wheel of Fortune",
    "image": "/cards/10-WheelOfFortune.png",
    "arcana": "major",
    "suit": null,
    "element": "Fire",
    "zodiac": "Sagittarius",
    "keywordsUpright": [
      "Cơ hội bất ngờ",
      "Thời cơ chuyển mình",
      "Bước ngoặt may mắn",
      "Thích ứng linh hoạt"
    ],
    "keywordsReversed": [
      "Biến động ngoài dự kiến",
      "Kháng cự thay đổi",
      "Thời điểm chưa thuận",
      "Cần kiên nhẫn chờ đợi"
    ],
    "meaningUpright": "Bánh xe thời gian đang xoay chuyển mang theo những cơ hội mới và bước ngoặt định mệnh cho sự nghiệp.",
    "meaningReversed": "Những thay đổi bất ngờ có thể nằm ngoài tầm kiểm soát của bạn; thích ứng là chìa khóa vàng lúc này.",
    "careerUpright": "Cơ hội nhảy vọt nghề nghiệp xuất hiện bất ngờ: một lời mời làm việc hấp dẫn, sự thay đổi tích cực trong tổ chức hoặc một dự án quy mô lớn mở ra.",
    "careerReversed": "Nếu mọi chuyện chưa diễn ra như ý muốn, hãy hiểu rằng đây là nốt trầm tự nhiên của chu kỳ. Chuẩn bị sẵn sàng để đón đợt sóng tiếp theo.",
    "careerAdvice": "Nắm bắt thời cơ khi nó xuất hiện và luôn giữ tâm thế linh hoạt trước mọi chuyển dịch của thị trường.",
    "reflectionQuestion": "Cơ hội mới nào đang manh nha xuất hiện mà bạn cần nhanh chóng nắm bắt thay vì chần chừ?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_11",
    "number": 11,
    "name": "Công Lý",
    "englishName": "Justice",
    "image": "/cards/11-Justice.png",
    "arcana": "major",
    "suit": null,
    "element": "Air",
    "zodiac": "Libra",
    "keywordsUpright": [
      "Minh bạch rõ ràng",
      "Đánh giá công tâm",
      "Quyết định lý trí",
      "Hợp đồng chuẩn mực"
    ],
    "keywordsReversed": [
      "Bất công đãi ngộ",
      "Thiếu minh bạch",
      "Tránh né trách nhiệm",
      "Quyết định cảm tính"
    ],
    "meaningUpright": "Sự thật, tính công bằng và sự liêm chính sẽ là thước đo chuẩn xác nhất cho mọi hành động.",
    "meaningReversed": "Cảm giác bị đối xử thiếu công bằng hoặc những tranh chấp hợp đồng cần được xem xét cẩn trọng.",
    "careerUpright": "Những nỗ lực chân chính của bạn sẽ được đánh giá công bằng qua các đợt review lương thưởng, thăng chức hoặc phê duyệt hợp đồng. Tính minh bạch mang lại uy tín lớn.",
    "careerReversed": "Đọc kỹ từng điều khoản pháp lý và hợp đồng trước khi ký kết; thẳng thắn đối thoại nếu cảm thấy quyền lợi bị xâm phạm.",
    "careerAdvice": "Luôn làm việc với tinh thần trách nhiệm cao, minh bạch dữ liệu và giữ gìn đạo đức nghề nghiệp.",
    "reflectionQuestion": "Mọi cam kết và thỏa thuận công việc của bạn hiện tại đã thực sự rõ ràng, sòng phẳng và minh bạch chưa?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_12",
    "number": 12,
    "name": "Người Treo Ngược",
    "englishName": "The Hanged Man",
    "image": "/cards/12-TheHangedMan.png",
    "arcana": "major",
    "suit": null,
    "element": "Water",
    "zodiac": "Pisces",
    "keywordsUpright": [
      "Đổi góc nhìn mới",
      "Tạm dừng quan sát",
      "Buông bỏ cố chấp",
      "Chờ đợi chín muồi"
    ],
    "keywordsReversed": [
      "Hy sinh vô ích",
      "Trì trệ bế tắc",
      "Cố chấp với thất bại",
      "Chần chừ kéo dài"
    ],
    "meaningUpright": "Đôi khi việc dừng lại và nhìn vấn đề từ góc độ hoàn toàn khác sẽ mở ra lối thoát mà bạn chưa từng thấy.",
    "meaningReversed": "Sự chấp nhận chịu đựng trong một môi trường làm việc độc hại không mang lại giá trị nào ngoài sự hao mòn.",
    "careerUpright": "Công việc có thể đang ở trạng thái chững lại tạm thời. Đừng sốt ruột; đây là khoảng thời gian quý giá để bạn tái cấu trúc tư duy và tìm ra hướng đi khác biệt.",
    "careerReversed": "Đừng tiếp tục hy sinh thời gian và sức lực cho những dự án không có tương lai hoặc một người quản lý không biết trân trọng bạn.",
    "careerAdvice": "Thay đổi cách tiếp cận vấn đề; giải pháp thường nằm ở góc nhìn mà bạn ít ngờ tới nhất.",
    "reflectionQuestion": "Nếu nhìn công việc hiện tại dưới góc độ của một khách hàng hoặc đối tác bên ngoài, bạn sẽ thấy điều gì cần cải tiến?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_13",
    "number": 13,
    "name": "Cái Chết",
    "englishName": "Death",
    "image": "/cards/13-Death.png",
    "arcana": "major",
    "suit": null,
    "element": "Water",
    "zodiac": "Scorpio",
    "keywordsUpright": [
      "Kết thúc chu kỳ cũ",
      "Chuyển hóa hoàn toàn",
      "Mở lối tái sinh",
      "Dứt khoát đổi mới"
    ],
    "keywordsReversed": [
      "Níu kéo quá khứ",
      "Sợ hãi thay đổi",
      "Trì hoãn điều tất yếu",
      "Mắc kẹt vùng an toàn"
    ],
    "meaningUpright": "Một giai đoạn cũ khép lại để nhường chỗ cho một khởi đầu mới mẻ và mạnh mẽ hơn bao giờ hết.",
    "meaningReversed": "Sự sợ hãi thay đổi khiến bạn bám víu vào những công việc không còn mang lại sự hào hứng và phát triển.",
    "careerUpright": "Dấu mốc của sự chuyển giao lớn: kết thúc một công việc cũ, tái cơ cấu phòng ban hoặc dứt khoát từ bỏ những thói quen làm việc kém hiệu quả để tái sinh sự nghiệp.",
    "careerReversed": "Hãy dũng cảm buông bỏ những điều đã hết hạn sử dụng trong công việc để đón nhận những cơ hội tươi mới đang chờ.",
    "careerAdvice": "Chấp nhận quy luật khép lại và mở ra; đừng ngại dọn dẹp không gian cũ để đón nguồn năng lượng mới.",
    "reflectionQuestion": "Thói quen hoặc gánh nặng nghề nghiệp nào bạn cần dứt khoát chấm dứt ngay hôm nay để giải phóng bản thân?",
    "yesNo": "no",
    "yesNoReversed": "no"
  },
  {
    "id": "card_14",
    "number": 14,
    "name": "Tiết Độ",
    "englishName": "Temperance",
    "image": "/cards/14-Temperance.png",
    "arcana": "major",
    "suit": null,
    "element": "Fire",
    "zodiac": "Sagittarius",
    "keywordsUpright": [
      "Cân bằng hài hòa",
      "Hợp tác đa dạng",
      "Kiên nhẫn điều độ",
      "Tích hợp thế mạnh"
    ],
    "keywordsReversed": [
      "Mất cân bằng",
      "Xung đột mục tiêu",
      "Vội vã cực đoan",
      "Bất đồng ý kiến"
    ],
    "meaningUpright": "Sự dung hòa khéo léo giữa các thái cực và khả năng giữ bình tĩnh sẽ tạo nên sức mạnh bền bỉ.",
    "meaningReversed": "Sự mất cân bằng giữa công việc và đời sống cá nhân đang bắt đầu ảnh hưởng tiêu cực đến sức khỏe của bạn.",
    "careerUpright": "Bạn đóng vai trò là cầu nối hòa giải tuyệt vời trong nhóm hoặc kết hợp nhuần nhuyễn các kỹ năng chuyên môn khác nhau để tạo ra giá trị độc bản.",
    "careerReversed": "Xem lại cách phân bổ thời gian và năng lượng; tránh làm việc quá sức dẫn đến kiệt sức hoặc thiếu tập trung.",
    "careerAdvice": "Giữ nhịp độ làm việc ổn định, kiên trì và tìm kiếm điểm cân bằng giữa chất lượng và tiến độ.",
    "reflectionQuestion": "Làm thế nào để bạn dung hòa tốt hơn giữa mục tiêu sự nghiệp tham vọng và sự an yên trong cuộc sống?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_15",
    "number": 15,
    "name": "Ác Quỷ",
    "englishName": "The Devil",
    "image": "/cards/15-TheDevil.png",
    "arcana": "major",
    "suit": null,
    "element": "Earth",
    "zodiac": "Capricorn",
    "keywordsUpright": [
      "Nhận diện ràng buộc",
      "Thao túng quyền lực",
      "Ám ảnh vật chất",
      "Tự giải phóng mình"
    ],
    "keywordsReversed": [
      "Phá vỡ xiềng xích",
      "Thoát khỏi độc hại",
      "Lấy lại quyền kiểm soát",
      "Tỉnh táo sáng suốt"
    ],
    "meaningUpright": "Bạn nhận diện được những cạm bẫy vô hình của sự phụ thuộc, tham vọng mù quáng hoặc môi trường độc hại.",
    "meaningReversed": "Bạn đang dần thoát khỏi sự ràng buộc và lấy lại quyền tự chủ đối với định hướng nghề nghiệp của mình.",
    "careerUpright": "Cảnh báo về môi trường công sở độc hại, sự cám dỗ của tiền bạc ngắn hạn nhưng đánh đổi đạo đức, hoặc cảm giác bị mắc kẹt vì mức lương ổn định.",
    "careerReversed": "Thời khắc thức tỉnh đã đến; bạn sẵn sàng cắt đứt những hợp đồng bất lợi hoặc rời bỏ môi trường không còn tôn trọng giá trị của bạn.",
    "careerAdvice": "Nhìn thẳng vào những nỗi sợ hãi đang giam cầm bạn; nhận ra rằng chiếc chìa khóa tự do luôn nằm trong tay bạn.",
    "reflectionQuestion": "Nỗi sợ nào (sợ mất thu nhập, sợ phán xét) đang khiến bạn chấp nhận ở lại một vị trí không còn hạnh phúc?",
    "yesNo": "no",
    "yesNoReversed": "yes"
  },
  {
    "id": "card_16",
    "number": 16,
    "name": "Toà Tháp",
    "englishName": "The Tower",
    "image": "/cards/16-TheTower.png",
    "arcana": "major",
    "suit": null,
    "element": "Fire",
    "zodiac": "Aries",
    "keywordsUpright": [
      "Đổ vỡ để tái thiết",
      "Sự thật phơi bày",
      "Thay đổi đột ngột",
      "Giải thoát nền móng cũ"
    ],
    "keywordsReversed": [
      "Né tránh khủng hoảng",
      "Trì hoãn sụp đổ",
      "Thiệt hại kiểm soát được",
      "Bài học tỉnh thức"
    ],
    "meaningUpright": "Những cấu trúc giả tạo hoặc nền móng lung lay sụp đổ để nhường chỗ cho sự thật vững chắc hơn.",
    "meaningReversed": "Bạn cảm nhận được cơn bão sắp tới nhưng đang cố gắng né tránh thay vì chủ động ứng phó.",
    "careerUpright": "Biến động lớn ngoài dự kiến: dự án bị hủy, thay đổi nhân sự cấp cao hoặc cú sốc công việc. Dù bất ngờ nhưng đây là cơ hội để bạn đập đi xây lại trên nền tảng đích thực.",
    "careerReversed": "Đừng cố cứu vãn những kế hoạch đã bộc lộ sai lầm cốt lõi. Hãy chấp nhận thực tế và bắt tay vào tái thiết.",
    "careerAdvice": "Giữ tâm thế bình thản trước biến động; đôi khi sự đổ vỡ là ơn phước để bạn thoát khỏi bế tắc.",
    "reflectionQuestion": "Nếu cấu trúc công việc hiện tại bắt buộc phải thay đổi, bạn sẽ xây dựng lại sự nghiệp trên nền móng nào?",
    "yesNo": "no",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_17",
    "number": 17,
    "name": "Ngôi Sao",
    "englishName": "The Star",
    "image": "/cards/17-TheStar.png",
    "arcana": "major",
    "suit": null,
    "element": "Air",
    "zodiac": "Aquarius",
    "keywordsUpright": [
      "Hy vọng tái sinh",
      "Tầm nhìn sáng sủa",
      "Cảm hứng dồi dào",
      "Niềm tin tương lai"
    ],
    "keywordsReversed": [
      "Mất niềm tin",
      "Hoài nghi hoang mang",
      "Thiếu lạc quan",
      "Xa rời thực tế"
    ],
    "meaningUpright": "Sau cơn giông bão, bầu trời lại sáng ngời ánh sao hy vọng, mang lại sự chữa lành và niềm tin vững chắc.",
    "meaningReversed": "Sự hoài nghi và cảm giác chán nản tạm thời đang che khuất những cơ hội tươi sáng đang chờ bạn phía trước.",
    "careerUpright": "Một luồng gió tươi mới mang lại cảm hứng sáng tạo và tầm nhìn dài hạn rõ ràng. Bạn tìm lại được niềm vui trong công việc và được mọi người tin tưởng giao phó.",
    "careerReversed": "Hãy nuôi dưỡng lại niềm tin vào năng lực cá nhân; đừng để những thất bại nhất thời làm lu mờ ước mơ lớn.",
    "careerAdvice": "Hãy hào phóng chia sẻ tri thức và giữ vững sự lạc quan; tương lai nghề nghiệp của bạn rất tươi sáng.",
    "reflectionQuestion": "Ước mơ sự nghiệp lý tưởng nhất của bạn là gì và bạn cần nuôi dưỡng nó như thế nào ngay từ hôm nay?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_18",
    "number": 18,
    "name": "Mặt Trăng",
    "englishName": "The Moon",
    "image": "/cards/18-TheMoon.png",
    "arcana": "major",
    "suit": null,
    "element": "Water",
    "zodiac": "Pisces",
    "keywordsUpright": [
      "Trực giác thấu suốt",
      "Giải mã mơ hồ",
      "Vượt qua lo âu",
      "Thận trọng quan sát"
    ],
    "keywordsReversed": [
      "Sáng tỏ hiểu lầm",
      "Vén màn bí mật",
      "Vượt qua ảo tưởng",
      "Tìm lại bình yên"
    ],
    "meaningUpright": "Đi qua vùng ánh sáng tranh tối tranh sáng đòi hỏi bạn phải tin vào bản lĩnh và không để nỗi sợ thao túng.",
    "meaningReversed": "Những sự việc khuất tất dần được đưa ra ánh sáng, giúp bạn nhìn rõ ai là bạn, ai là đối thủ trong công việc.",
    "careerUpright": "Tình hình công việc có thể đang thiếu thông tin rõ ràng hoặc có những cạnh tranh ngầm. Hãy dựa vào số liệu thực tế và linh cảm để tránh những cạm bẫy.",
    "careerReversed": "Những nghi vấn hoặc lo âu vô căn cứ sẽ sớm tan biến khi bức tranh toàn cảnh được làm rõ.",
    "careerAdvice": "Không vội đưa ra kết luận khi chưa đủ chứng cứ; giữ sự thận trọng và bình tĩnh trong mọi trao đổi.",
    "reflectionQuestion": "Nỗi lo âu lớn nhất về công việc hiện tại của bạn có thực sự dựa trên sự thật hay do tưởng tượng tạo nên?",
    "yesNo": "maybe",
    "yesNoReversed": "yes"
  },
  {
    "id": "card_19",
    "number": 19,
    "name": "Mặt Trời",
    "englishName": "The Sun",
    "image": "/cards/19-TheSun.png",
    "arcana": "major",
    "suit": null,
    "element": "Fire",
    "zodiac": "Leo",
    "keywordsUpright": [
      "Thành công vang dội",
      "Năng lượng rực rỡ",
      "Công nhận xứng đáng",
      "Lạc quan tràn đầy"
    ],
    "keywordsReversed": [
      "Thành công tạm hoãn",
      "Quá tự tin",
      "Cần thêm kiên nhẫn",
      "Tỏa sáng nội tại"
    ],
    "meaningUpright": "Ánh sáng rực rỡ chiếu rọi mang lại niềm vui trọn vẹn, sự minh bạch và những thành tựu rực rỡ.",
    "meaningReversed": "Thành công chỉ đang đến chậm hơn một chút; hãy duy trì thái độ tích cực và khiêm tốn.",
    "careerUpright": "Thời kỳ đỉnh cao của sự nghiệp: dự án thành công xuất sắc, được vinh danh, tăng lương thăng chức và tạo được tầm ảnh hưởng lớn trong tổ chức.",
    "careerReversed": "Tránh chủ quan hoặc tự mãn quá sớm; hãy tiếp tục duy trì tinh thần học hỏi để giữ vững phong độ.",
    "careerAdvice": "Tự tin tỏa sáng và lan tỏa năng lượng tích cực đến đồng nghiệp xung quanh; bạn xứng đáng với thành quả này.",
    "reflectionQuestion": "Thành quả rực rỡ nào bạn vừa đạt được mà bạn cần cho phép bản thân tự hào và ăn mừng xứng đáng?",
    "yesNo": "yes",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_20",
    "number": 20,
    "name": "Phán Xét",
    "englishName": "Judgement",
    "image": "/cards/20-Judgement.png",
    "arcana": "major",
    "suit": null,
    "element": "Fire",
    "zodiac": "Scorpio",
    "keywordsUpright": [
      "Tiếng gọi sứ mệnh",
      "Đánh giá lại bản thân",
      "Tỉnh thức nghề nghiệp",
      "Bước lên tầm cao mới"
    ],
    "keywordsReversed": [
      "Tự phán xét khắc nghiệt",
      "Bỏ lỡ tiếng gọi",
      "Trì hoãn quyết định",
      "Cảm giác tội lỗi"
    ],
    "meaningUpright": "Thời khắc của sự thức tỉnh: bạn lắng nghe tiếng gọi từ sâu thẳm để bước sang một chương mới đầy ý nghĩa.",
    "meaningReversed": "Sự tự ti và phán xét bản thân quá mức đang níu chân bạn trước cơ hội thăng tiến xứng đáng.",
    "careerUpright": "Một quyết định mang tính bước ngoặt giải phóng bạn khỏi những giới hạn cũ. Bạn nhận ra sứ mệnh thực sự và sẵn sàng nhận trách nhiệm lớn hơn trong sự nghiệp.",
    "careerReversed": "Hãy tha thứ cho những sai lầm trong quá khứ và xem chúng là bài học vô giá để tự tin tiến bước.",
    "careerAdvice": "Lắng nghe tiếng gọi nội tâm và dũng cảm đưa ra quyết định nâng tầm bản thân lên nấc thang mới.",
    "reflectionQuestion": "Tiếng gọi sự nghiệp đích thực nào đang thôi thúc bạn bước ra khỏi vùng an toàn bấy lâu nay?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_21",
    "number": 21,
    "name": "Thế Giới",
    "englishName": "The World",
    "image": "/cards/21-TheWorld.png",
    "arcana": "major",
    "suit": null,
    "element": "Earth",
    "zodiac": "Capricorn",
    "keywordsUpright": [
      "Viên mãn trọn vẹn",
      "Hoàn thành xuất sắc",
      "Mở rộng quốc tế",
      "Đạt đến đỉnh cao"
    ],
    "keywordsReversed": [
      "Chưa hoàn tất khâu cuối",
      "Thiếu sót nhỏ",
      "Trì hoãn cán đích",
      "Cần nỗ lực chặng cuối"
    ],
    "meaningUpright": "Một vòng cung vĩ đại khép lại trong sự viên mãn, mở ra một vũ trụ cơ hội thênh thang và tự do.",
    "meaningReversed": "Bạn đã đi được 99% chặng đường; chỉ cần một chút tập trung nữa để hoàn thành xuất sắc mục tiêu.",
    "careerUpright": "Thành tựu đỉnh cao trong sự nghiệp: hoàn thành xuất sắc một chương trình lớn, mở rộng tầm ảnh hưởng toàn cầu hoặc đạt được vị thế chuyên gia đầu ngành.",
    "careerReversed": "Đừng bỏ cuộc ở mét cuối cùng; hãy rà soát lại các khâu chuẩn bị để hoàn thành trọn vẹn dự án.",
    "careerAdvice": "Tận hưởng niềm vui của sự hoàn thành và sẵn sàng cho những chân trời rộng lớn tiếp theo.",
    "reflectionQuestion": "Đích đến sự nghiệp nào mà khi hoàn thành sẽ giúp bạn cảm thấy hoàn toàn tự hào và trọn vẹn?",
    "yesNo": "yes",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_22",
    "number": 22,
    "name": "Át Gậy",
    "englishName": "Ace of Wands",
    "image": "/cards/Wands01.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Aries, Leo, Sagittarius",
    "keywordsUpright": [
      "Khởi đầu mới",
      "Hạt giống Gậy",
      "Cơ hội vàng"
    ],
    "keywordsReversed": [
      "Bỏ lỡ thời cơ",
      "Chưa sẵn sàng",
      "Kế hoạch dang dở"
    ],
    "meaningUpright": "Lá Át Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Khởi đầu đầy cảm hứng, ý tưởng kinh doanh mới và sự chủ động bứt phá.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Át Gậy cảnh báo: Trì hoãn khởi động, thiếu động lực hoặc bế tắc cảm hứng tạm thời.",
    "careerUpright": "Về sự nghiệp và tài chính: Khởi đầu đầy cảm hứng, ý tưởng kinh doanh mới và sự chủ động bứt phá. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Trì hoãn khởi động, thiếu động lực hoặc bế tắc cảm hứng tạm thời. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Át Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Át Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_23",
    "number": 23,
    "name": "Hai Gậy",
    "englishName": "Two of Wands",
    "image": "/cards/Wands02.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Aries",
    "keywordsUpright": [
      "Năng lượng Gậy",
      "Hai Gậy",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Gậy chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Hai Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Lập kế hoạch dài hạn, mở rộng hợp tác quốc tế hoặc đối tác chiến lược.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hai Gậy cảnh báo: Thiếu chuẩn bị, lo sợ bước ra ngoài vùng an toàn hoặc chậm trễ kế hoạch.",
    "careerUpright": "Về sự nghiệp và tài chính: Lập kế hoạch dài hạn, mở rộng hợp tác quốc tế hoặc đối tác chiến lược. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Thiếu chuẩn bị, lo sợ bước ra ngoài vùng an toàn hoặc chậm trễ kế hoạch. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hai Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hai Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_24",
    "number": 24,
    "name": "Ba Gậy",
    "englishName": "Three of Wands",
    "image": "/cards/Wands03.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Aries",
    "keywordsUpright": [
      "Năng lượng Gậy",
      "Ba Gậy",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Gậy chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Ba Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Cơ hội mở rộng quy mô, dự án vươn xa và thu hoạch bước đầu.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Ba Gậy cảnh báo: Trở ngại khách quan, kế hoạch mở rộng gặp khó và cần điều chỉnh tiến độ.",
    "careerUpright": "Về sự nghiệp và tài chính: Cơ hội mở rộng quy mô, dự án vươn xa và thu hoạch bước đầu. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Trở ngại khách quan, kế hoạch mở rộng gặp khó và cần điều chỉnh tiến độ. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Ba Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Ba Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_25",
    "number": 25,
    "name": "Bốn Gậy",
    "englishName": "Four of Wands",
    "image": "/cards/Wands04.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Aries",
    "keywordsUpright": [
      "Năng lượng Gậy",
      "Bốn Gậy",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Gậy chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Bốn Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Cột mốc thành công, kỷ niệm hoàn thành dự án và sự ổn định đội nhóm.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Bốn Gậy cảnh báo: Bất đồng nội bộ, môi trường làm việc căng thẳng và thiếu sự ghi nhận.",
    "careerUpright": "Về sự nghiệp và tài chính: Cột mốc thành công, kỷ niệm hoàn thành dự án và sự ổn định đội nhóm. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Bất đồng nội bộ, môi trường làm việc căng thẳng và thiếu sự ghi nhận. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Bốn Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Bốn Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_26",
    "number": 26,
    "name": "Năm Gậy",
    "englishName": "Five of Wands",
    "image": "/cards/Wands05.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Leo",
    "keywordsUpright": [
      "Năng lượng Gậy",
      "Năm Gậy",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Gậy chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Năm Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Cạnh tranh lành mạnh, tranh luận ý tưởng và hoàn thiện qua cọ xát.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Năm Gậy cảnh báo: Xung đột tiêu cực, cạnh tranh không lành mạnh và bất hòa quan điểm.",
    "careerUpright": "Về sự nghiệp và tài chính: Cạnh tranh lành mạnh, tranh luận ý tưởng và hoàn thiện qua cọ xát. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Xung đột tiêu cực, cạnh tranh không lành mạnh và bất hòa quan điểm. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Năm Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Năm Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_27",
    "number": 27,
    "name": "Sáu Gậy",
    "englishName": "Six of Wands",
    "image": "/cards/Wands06.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Leo",
    "keywordsUpright": [
      "Năng lượng Gậy",
      "Sáu Gậy",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Gậy chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Sáu Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Chiến thắng vẻ vang, được tập thể tôn vinh và thăng tiến chức vụ.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Sáu Gậy cảnh báo: Thành công bị hoãn lại, thiếu sự công nhận hoặc tự mãn quá sớm.",
    "careerUpright": "Về sự nghiệp và tài chính: Chiến thắng vẻ vang, được tập thể tôn vinh và thăng tiến chức vụ. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Thành công bị hoãn lại, thiếu sự công nhận hoặc tự mãn quá sớm. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Sáu Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Sáu Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_28",
    "number": 28,
    "name": "Bảy Gậy",
    "englishName": "Seven of Wands",
    "image": "/cards/Wands07.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Leo",
    "keywordsUpright": [
      "Năng lượng Gậy",
      "Bảy Gậy",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Gậy chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Bảy Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Bảo vệ quan điểm, kiên định trước áp lực và giữ vững lập trường.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Bảy Gậy cảnh báo: Bị lấn lướt, quá tải trước sự phản đối và cần củng cố lại lập luận.",
    "careerUpright": "Về sự nghiệp và tài chính: Bảo vệ quan điểm, kiên định trước áp lực và giữ vững lập trường. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Bị lấn lướt, quá tải trước sự phản đối và cần củng cố lại lập luận. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Bảy Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Bảy Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_29",
    "number": 29,
    "name": "Tám Gậy",
    "englishName": "Eight of Wands",
    "image": "/cards/Wands08.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Sagittarius",
    "keywordsUpright": [
      "Năng lượng Gậy",
      "Tám Gậy",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Gậy chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Tám Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Tiến độ thần tốc, tin tức công việc quan trọng bay đến và hành động dứt khoát.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Tám Gậy cảnh báo: Chậm trễ tiến độ, thông tin bị nghẽn mạch hoặc hành động hấp tấp.",
    "careerUpright": "Về sự nghiệp và tài chính: Tiến độ thần tốc, tin tức công việc quan trọng bay đến và hành động dứt khoát. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Chậm trễ tiến độ, thông tin bị nghẽn mạch hoặc hành động hấp tấp. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Tám Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Tám Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_30",
    "number": 30,
    "name": "Chín Gậy",
    "englishName": "Nine of Wands",
    "image": "/cards/Wands09.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Sagittarius",
    "keywordsUpright": [
      "Năng lượng Gậy",
      "Chín Gậy",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Gậy chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Chín Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Bền bỉ phòng thủ, bảo vệ thành quả và kiên cường vượt qua thử thách cuối.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Chín Gậy cảnh báo: Kiệt sức do phòng thủ quá lâu, e ngại rủi ro và cần chia sẻ bớt gánh nặng.",
    "careerUpright": "Về sự nghiệp và tài chính: Bền bỉ phòng thủ, bảo vệ thành quả và kiên cường vượt qua thử thách cuối. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Kiệt sức do phòng thủ quá lâu, e ngại rủi ro và cần chia sẻ bớt gánh nặng. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Chín Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Chín Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_31",
    "number": 31,
    "name": "Mười Gậy",
    "englishName": "Ten of Wands",
    "image": "/cards/Wands10.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Sagittarius",
    "keywordsUpright": [
      "Năng lượng Gậy",
      "Mười Gậy",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Gậy chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Mười Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Gánh nặng trách nhiệm, quá tải công việc và cần học cách ủy quyền.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Mười Gậy cảnh báo: Quá tải nghiêm trọng, kiệt quệ sức lực và cần buông bớt đầu việc.",
    "careerUpright": "Về sự nghiệp và tài chính: Gánh nặng trách nhiệm, quá tải công việc và cần học cách ủy quyền. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Quá tải nghiêm trọng, kiệt quệ sức lực và cần buông bớt đầu việc. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Mười Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Mười Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_32",
    "number": 32,
    "name": "Tiểu Đồng Gậy",
    "englishName": "Page of Wands",
    "image": "/cards/Wands11.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Aries, Leo, Sagittarius",
    "keywordsUpright": [
      "Hình mẫu Tiểu Đồng",
      "Làm chủ Gậy",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Tiểu Đồng Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Người khởi xướng nhiệt huyết, khám phá dự án mới và học hỏi nhanh nhạy.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Tiểu Đồng Gậy cảnh báo: Hăng hái nhất thời, thiếu kiên trì và dễ nản lòng khi gặp khó khăn.",
    "careerUpright": "Về sự nghiệp và tài chính: Người khởi xướng nhiệt huyết, khám phá dự án mới và học hỏi nhanh nhạy. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Hăng hái nhất thời, thiếu kiên trì và dễ nản lòng khi gặp khó khăn. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Tiểu Đồng Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Tiểu Đồng Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_33",
    "number": 33,
    "name": "Hiệp Sĩ Gậy",
    "englishName": "Knight of Wands",
    "image": "/cards/Wands12.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Sagittarius",
    "keywordsUpright": [
      "Hình mẫu Hiệp Sĩ",
      "Làm chủ Gậy",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Hiệp Sĩ Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Tiến công quyết liệt, tinh thần xung kích và dám nghĩ dám làm.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hiệp Sĩ Gậy cảnh báo: Nóng vội bốc đồng, quyết định liều lĩnh gây thiệt hại cho dự án.",
    "careerUpright": "Về sự nghiệp và tài chính: Tiến công quyết liệt, tinh thần xung kích và dám nghĩ dám làm. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Nóng vội bốc đồng, quyết định liều lĩnh gây thiệt hại cho dự án. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hiệp Sĩ Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hiệp Sĩ Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_34",
    "number": 34,
    "name": "Hoàng Hậu Gậy",
    "englishName": "Queen of Wands",
    "image": "/cards/Wands13.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Leo",
    "keywordsUpright": [
      "Hình mẫu Hoàng Hậu",
      "Làm chủ Gậy",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Hoàng Hậu Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Nhà lãnh đạo truyền cảm hứng, sự tự tin quyến rũ và thúc đẩy tinh thần đội nhóm.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hoàng Hậu Gậy cảnh báo: Độc đoán, dễ nóng giận hoặc áp đặt ý muốn cá nhân lên tập thể.",
    "careerUpright": "Về sự nghiệp và tài chính: Nhà lãnh đạo truyền cảm hứng, sự tự tin quyến rũ và thúc đẩy tinh thần đội nhóm. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Độc đoán, dễ nóng giận hoặc áp đặt ý muốn cá nhân lên tập thể. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hoàng Hậu Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hoàng Hậu Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_35",
    "number": 35,
    "name": "Vua Gậy",
    "englishName": "King of Wands",
    "image": "/cards/Wands14.png",
    "arcana": "minor",
    "suit": "wands",
    "element": "Lửa (Ý chí & Sáng tạo)",
    "zodiac": "Aries",
    "keywordsUpright": [
      "Hình mẫu Vua",
      "Làm chủ Gậy",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Vua Gậy đại diện cho Sức sáng tạo, đam mê, khởi xướng dự án và động lực bứt phá. Năng lượng chủ đạo: Nhà điều hành bản lĩnh, tầm nhìn chiến lược vĩ mô và dẫn dắt tổ chức thành công.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Vua Gậy cảnh báo: Chuyên quyền, kỳ vọng phi thực tế hoặc quản lý vi mô ngột ngạt.",
    "careerUpright": "Về sự nghiệp và tài chính: Nhà điều hành bản lĩnh, tầm nhìn chiến lược vĩ mô và dẫn dắt tổ chức thành công. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Chuyên quyền, kỳ vọng phi thực tế hoặc quản lý vi mô ngột ngạt. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Vua Gậy: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Vua Gậy muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_36",
    "number": 36,
    "name": "Át Cốc",
    "englishName": "Ace of Cups",
    "image": "/cards/Cups01.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Cancer, Scorpio, Pisces",
    "keywordsUpright": [
      "Khởi đầu mới",
      "Hạt giống Cốc",
      "Cơ hội vàng"
    ],
    "keywordsReversed": [
      "Bỏ lỡ thời cơ",
      "Chưa sẵn sàng",
      "Kế hoạch dang dở"
    ],
    "meaningUpright": "Lá Át Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Cảm hứng dồi dào, khởi đầu dự án giàu ý nghĩa nhân văn và môi trường gắn kết.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Át Cốc cảnh báo: Cảm xúc thất thường, thiếu nhiệt huyết hoặc cảm thấy công việc vô vị.",
    "careerUpright": "Về sự nghiệp và tài chính: Cảm hứng dồi dào, khởi đầu dự án giàu ý nghĩa nhân văn và môi trường gắn kết. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Cảm xúc thất thường, thiếu nhiệt huyết hoặc cảm thấy công việc vô vị. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Át Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Át Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_37",
    "number": 37,
    "name": "Hai Cốc",
    "englishName": "Two of Cups",
    "image": "/cards/Cups02.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Cancer",
    "keywordsUpright": [
      "Năng lượng Cốc",
      "Hai Cốc",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Cốc chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Hai Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Hợp tác ăn ý, đối tác tin cậy và sự tôn trọng song phương trong công việc.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hai Cốc cảnh báo: Bất đồng đối tác, giao tiếp trục trặc và thiếu niềm tin lẫn nhau.",
    "careerUpright": "Về sự nghiệp và tài chính: Hợp tác ăn ý, đối tác tin cậy và sự tôn trọng song phương trong công việc. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Bất đồng đối tác, giao tiếp trục trặc và thiếu niềm tin lẫn nhau. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hai Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hai Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_38",
    "number": 38,
    "name": "Ba Cốc",
    "englishName": "Three of Cups",
    "image": "/cards/Cups03.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Cancer",
    "keywordsUpright": [
      "Năng lượng Cốc",
      "Ba Cốc",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Cốc chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Ba Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Ăn mừng thắng lợi, tinh thần đồng đội thăng hoa và hoàn thành mỹ mãn.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Ba Cốc cảnh báo: Bè phái công sở, buôn chuyện gây xao nhãng và chia rẽ đội ngũ.",
    "careerUpright": "Về sự nghiệp và tài chính: Ăn mừng thắng lợi, tinh thần đồng đội thăng hoa và hoàn thành mỹ mãn. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Bè phái công sở, buôn chuyện gây xao nhãng và chia rẽ đội ngũ. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Ba Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Ba Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_39",
    "number": 39,
    "name": "Bốn Cốc",
    "englishName": "Four of Cups",
    "image": "/cards/Cups04.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Cancer",
    "keywordsUpright": [
      "Năng lượng Cốc",
      "Bốn Cốc",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Cốc chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Bốn Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Tự chiêm nghiệm, đánh giá lại cơ hội và tìm kiếm động lực sâu sắc hơn.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Bốn Cốc cảnh báo: Thờ ơ, bỏ lỡ cơ hội quý giá vì sự chán nản thụ động.",
    "careerUpright": "Về sự nghiệp và tài chính: Tự chiêm nghiệm, đánh giá lại cơ hội và tìm kiếm động lực sâu sắc hơn. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Thờ ơ, bỏ lỡ cơ hội quý giá vì sự chán nản thụ động. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Bốn Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Bốn Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "yes"
  },
  {
    "id": "card_40",
    "number": 40,
    "name": "Năm Cốc",
    "englishName": "Five of Cups",
    "image": "/cards/Cups05.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Scorpio",
    "keywordsUpright": [
      "Năng lượng Cốc",
      "Năm Cốc",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Cốc chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Năm Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Chấp nhận mất mát nhỏ, rút ra bài học kinh nghiệm và hướng về phía trước.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Năm Cốc cảnh báo: Gặm nhấm thất bại cũ, bi quan quá mức và không chịu tiến lên.",
    "careerUpright": "Về sự nghiệp và tài chính: Chấp nhận mất mát nhỏ, rút ra bài học kinh nghiệm và hướng về phía trước. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Gặm nhấm thất bại cũ, bi quan quá mức và không chịu tiến lên. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Năm Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Năm Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "yes"
  },
  {
    "id": "card_41",
    "number": 41,
    "name": "Sáu Cốc",
    "englishName": "Six of Cups",
    "image": "/cards/Cups06.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Scorpio",
    "keywordsUpright": [
      "Năng lượng Cốc",
      "Sáu Cốc",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Cốc chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Sáu Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Tái ngộ đồng nghiệp cũ, kết nối mạng lưới thân quen và kế thừa kinh nghiệm.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Sáu Cốc cảnh báo: Bám víu thói quen lỗi thời, không chịu đổi mới phương pháp làm việc.",
    "careerUpright": "Về sự nghiệp và tài chính: Tái ngộ đồng nghiệp cũ, kết nối mạng lưới thân quen và kế thừa kinh nghiệm. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Bám víu thói quen lỗi thời, không chịu đổi mới phương pháp làm việc. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Sáu Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Sáu Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_42",
    "number": 42,
    "name": "Bảy Cốc",
    "englishName": "Seven of Cups",
    "image": "/cards/Cups07.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Scorpio",
    "keywordsUpright": [
      "Năng lượng Cốc",
      "Bảy Cốc",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Cốc chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Bảy Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Nhiều lựa chọn hấp dẫn, cần phân định rõ ràng giữa thực tế và ảo tưởng.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Bảy Cốc cảnh báo: Lạc lối giữa các ảo tưởng, thiếu thực tế và mất tập trung vào mục tiêu.",
    "careerUpright": "Về sự nghiệp và tài chính: Nhiều lựa chọn hấp dẫn, cần phân định rõ ràng giữa thực tế và ảo tưởng. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Lạc lối giữa các ảo tưởng, thiếu thực tế và mất tập trung vào mục tiêu. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Bảy Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Bảy Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_43",
    "number": 43,
    "name": "Tám Cốc",
    "englishName": "Eight of Cups",
    "image": "/cards/Cups08.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Pisces",
    "keywordsUpright": [
      "Năng lượng Cốc",
      "Tám Cốc",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Cốc chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Tám Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Dũng cảm rời bỏ vị trí không còn phù hợp để tìm kiếm chân trời mới.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Tám Cốc cảnh báo: Níu kéo vị trí độc hại, sợ hãi bước đi dù biết không còn tương lai.",
    "careerUpright": "Về sự nghiệp và tài chính: Dũng cảm rời bỏ vị trí không còn phù hợp để tìm kiếm chân trời mới. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Níu kéo vị trí độc hại, sợ hãi bước đi dù biết không còn tương lai. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Tám Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Tám Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "no"
  },
  {
    "id": "card_44",
    "number": 44,
    "name": "Chín Cốc",
    "englishName": "Nine of Cups",
    "image": "/cards/Cups09.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Pisces",
    "keywordsUpright": [
      "Năng lượng Cốc",
      "Chín Cốc",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Cốc chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Chín Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Sự hài lòng trọn vẹn, thỏa mãn với vị trí công việc và đãi ngộ xứng đáng.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Chín Cốc cảnh báo: Thỏa mãn nửa vời, tự cao tự đại hoặc nhận lại ít hơn mong đợi.",
    "careerUpright": "Về sự nghiệp và tài chính: Sự hài lòng trọn vẹn, thỏa mãn với vị trí công việc và đãi ngộ xứng đáng. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Thỏa mãn nửa vời, tự cao tự đại hoặc nhận lại ít hơn mong đợi. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Chín Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Chín Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_45",
    "number": 45,
    "name": "Mười Cốc",
    "englishName": "Ten of Cups",
    "image": "/cards/Cups10.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Pisces",
    "keywordsUpright": [
      "Năng lượng Cốc",
      "Mười Cốc",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Cốc chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Mười Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Môi trường công sở lý tưởng, sự đồng lòng tuyệt đối và hạnh phúc bền vững.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Mười Cốc cảnh báo: Mâu thuẫn văn hóa công ty, mất gắn kết đội nhóm và cảm giác cô lập.",
    "careerUpright": "Về sự nghiệp và tài chính: Môi trường công sở lý tưởng, sự đồng lòng tuyệt đối và hạnh phúc bền vững. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Mâu thuẫn văn hóa công ty, mất gắn kết đội nhóm và cảm giác cô lập. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Mười Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Mười Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_46",
    "number": 46,
    "name": "Tiểu Đồng Cốc",
    "englishName": "Page of Cups",
    "image": "/cards/Cups11.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Cancer, Scorpio, Pisces",
    "keywordsUpright": [
      "Hình mẫu Tiểu Đồng",
      "Làm chủ Cốc",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Tiểu Đồng Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Ý tưởng sáng tạo bay bổng, sự nhiệt thành và nhạy bén với cảm xúc người khác.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Tiểu Đồng Cốc cảnh báo: Cảm xúc lấn át lý trí, thiếu thực tế trong đề xuất dự án.",
    "careerUpright": "Về sự nghiệp và tài chính: Ý tưởng sáng tạo bay bổng, sự nhiệt thành và nhạy bén với cảm xúc người khác. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Cảm xúc lấn át lý trí, thiếu thực tế trong đề xuất dự án. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Tiểu Đồng Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Tiểu Đồng Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_47",
    "number": 47,
    "name": "Hiệp Sĩ Cốc",
    "englishName": "Knight of Cups",
    "image": "/cards/Cups12.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Pisces",
    "keywordsUpright": [
      "Hình mẫu Hiệp Sĩ",
      "Làm chủ Cốc",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Hiệp Sĩ Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Nhà ngoại giao tài ba, theo đuổi đam mê và mang lại giải pháp hòa giải.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hiệp Sĩ Cốc cảnh báo: Hứa hẹn suông, né tránh trách nhiệm khi phát sinh sự cố.",
    "careerUpright": "Về sự nghiệp và tài chính: Nhà ngoại giao tài ba, theo đuổi đam mê và mang lại giải pháp hòa giải. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Hứa hẹn suông, né tránh trách nhiệm khi phát sinh sự cố. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hiệp Sĩ Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hiệp Sĩ Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_48",
    "number": 48,
    "name": "Hoàng Hậu Cốc",
    "englishName": "Queen of Cups",
    "image": "/cards/Cups13.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Cancer",
    "keywordsUpright": [
      "Hình mẫu Hoàng Hậu",
      "Làm chủ Cốc",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Hoàng Hậu Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Sự thấu cảm sâu sắc, hỗ trợ đồng nghiệp tận tâm và trực giác nhạy bén.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hoàng Hậu Cốc cảnh báo: Quá nhạy cảm, dễ suy diễn tiêu cực và bị kiệt sức vì chuyện thị phi.",
    "careerUpright": "Về sự nghiệp và tài chính: Sự thấu cảm sâu sắc, hỗ trợ đồng nghiệp tận tâm và trực giác nhạy bén. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Quá nhạy cảm, dễ suy diễn tiêu cực và bị kiệt sức vì chuyện thị phi. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hoàng Hậu Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hoàng Hậu Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_49",
    "number": 49,
    "name": "Vua Cốc",
    "englishName": "King of Cups",
    "image": "/cards/Cups14.png",
    "arcana": "minor",
    "suit": "cups",
    "element": "Nước (Cảm xúc & Mối quan hệ)",
    "zodiac": "Scorpio",
    "keywordsUpright": [
      "Hình mẫu Vua",
      "Làm chủ Cốc",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Vua Cốc đại diện cho Mối quan hệ đồng nghiệp, sự đồng cảm, văn hóa doanh nghiệp và sự hài lòng nội tâm. Năng lượng chủ đạo: Làm chủ cảm xúc, lãnh đạo bằng sự tử tế và quản lý khủng hoảng khéo léo.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Vua Cốc cảnh báo: Thao túng tâm lý, thiếu nhất quán hoặc đưa ra quyết định cảm tính.",
    "careerUpright": "Về sự nghiệp và tài chính: Làm chủ cảm xúc, lãnh đạo bằng sự tử tế và quản lý khủng hoảng khéo léo. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Thao túng tâm lý, thiếu nhất quán hoặc đưa ra quyết định cảm tính. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Vua Cốc: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Vua Cốc muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_50",
    "number": 50,
    "name": "Át Kiếm",
    "englishName": "Ace of Swords",
    "image": "/cards/Swords01.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Gemini, Libra, Aquarius",
    "keywordsUpright": [
      "Khởi đầu mới",
      "Hạt giống Kiếm",
      "Cơ hội vàng"
    ],
    "keywordsReversed": [
      "Bỏ lỡ thời cơ",
      "Chưa sẵn sàng",
      "Kế hoạch dang dở"
    ],
    "meaningUpright": "Lá Át Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Ý tưởng đột phá, sự thật sáng tỏ và đưa ra quyết định sắc bén dứt khoát.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Át Kiếm cảnh báo: Hiểu lầm tai hại, tư duy rối loạn hoặc thông tin bị bóp méo.",
    "careerUpright": "Về sự nghiệp và tài chính: Ý tưởng đột phá, sự thật sáng tỏ và đưa ra quyết định sắc bén dứt khoát. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Hiểu lầm tai hại, tư duy rối loạn hoặc thông tin bị bóp méo. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Át Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Át Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_51",
    "number": 51,
    "name": "Hai Kiếm",
    "englishName": "Two of Swords",
    "image": "/cards/Swords02.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Libra",
    "keywordsUpright": [
      "Năng lượng Kiếm",
      "Hai Kiếm",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Kiếm chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Hai Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Cân nhắc kỹ lưỡng, giữ thế trung lập và tìm kiếm thêm dữ liệu trước khi chọn.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hai Kiếm cảnh báo: Bế tắc ra quyết định, chần chừ do dự và để lỡ thời cơ vàng.",
    "careerUpright": "Về sự nghiệp và tài chính: Cân nhắc kỹ lưỡng, giữ thế trung lập và tìm kiếm thêm dữ liệu trước khi chọn. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Bế tắc ra quyết định, chần chừ do dự và để lỡ thời cơ vàng. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hai Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hai Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_52",
    "number": 52,
    "name": "Ba Kiếm",
    "englishName": "Three of Swords",
    "image": "/cards/Swords03.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Libra",
    "keywordsUpright": [
      "Năng lượng Kiếm",
      "Ba Kiếm",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Kiếm chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Ba Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Vượt qua nỗi đau thất bại, giải phóng những tổn thương nghề nghiệp cũ.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Ba Kiếm cảnh báo: Chữa lành thất bại, dần buông bỏ ấm ức và phục hồi tinh thần.",
    "careerUpright": "Về sự nghiệp và tài chính: Vượt qua nỗi đau thất bại, giải phóng những tổn thương nghề nghiệp cũ. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Chữa lành thất bại, dần buông bỏ ấm ức và phục hồi tinh thần. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Ba Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Ba Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_53",
    "number": 53,
    "name": "Bốn Kiếm",
    "englishName": "Four of Swords",
    "image": "/cards/Swords04.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Libra",
    "keywordsUpright": [
      "Năng lượng Kiếm",
      "Bốn Kiếm",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Kiếm chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Bốn Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Nghỉ ngơi tái tạo năng lượng, tĩnh tâm và phục hồi trước trận đánh lớn.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Bốn Kiếm cảnh báo: Kiệt sức do không chịu nghỉ, sốt ruột quay lại khi chưa đủ năng lượng.",
    "careerUpright": "Về sự nghiệp và tài chính: Nghỉ ngơi tái tạo năng lượng, tĩnh tâm và phục hồi trước trận đánh lớn. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Kiệt sức do không chịu nghỉ, sốt ruột quay lại khi chưa đủ năng lượng. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Bốn Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Bốn Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_54",
    "number": 54,
    "name": "Năm Kiếm",
    "englishName": "Five of Swords",
    "image": "/cards/Swords05.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Aquarius",
    "keywordsUpright": [
      "Năng lượng Kiếm",
      "Năm Kiếm",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Kiếm chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Năm Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Nhận thức bài học thắng bại, chọn lọc trận chiến xứng đáng và bảo vệ uy tín.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Năm Kiếm cảnh báo: Hòa giải xung đột, từ bỏ tranh cãi vô bổ và cùng tìm giải pháp chung.",
    "careerUpright": "Về sự nghiệp và tài chính: Nhận thức bài học thắng bại, chọn lọc trận chiến xứng đáng và bảo vệ uy tín. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Hòa giải xung đột, từ bỏ tranh cãi vô bổ và cùng tìm giải pháp chung. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Năm Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Năm Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_55",
    "number": 55,
    "name": "Sáu Kiếm",
    "englishName": "Six of Swords",
    "image": "/cards/Swords06.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Aquarius",
    "keywordsUpright": [
      "Năng lượng Kiếm",
      "Sáu Kiếm",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Kiếm chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Sáu Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Chuyển đổi suôn sẻ, rời xa vùng sóng gió để tiến vào vùng nước êm đềm.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Sáu Kiếm cảnh báo: Chuyển giao trắc trở, quá khứ níu chân và khó khăn thích nghi môi trường mới.",
    "careerUpright": "Về sự nghiệp và tài chính: Chuyển đổi suôn sẻ, rời xa vùng sóng gió để tiến vào vùng nước êm đềm. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Chuyển giao trắc trở, quá khứ níu chân và khó khăn thích nghi môi trường mới. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Sáu Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Sáu Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_56",
    "number": 56,
    "name": "Bảy Kiếm",
    "englishName": "Seven of Swords",
    "image": "/cards/Swords07.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Aquarius",
    "keywordsUpright": [
      "Năng lượng Kiếm",
      "Bảy Kiếm",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Kiếm chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Bảy Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Chiến lược thông minh, linh hoạt ứng biến và bảo mật thông tin dự án.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Bảy Kiếm cảnh báo: Hành vi thiếu minh bạch bị bại lộ, cần sửa chữa sai lầm một cách thẳng thắn.",
    "careerUpright": "Về sự nghiệp và tài chính: Chiến lược thông minh, linh hoạt ứng biến và bảo mật thông tin dự án. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Hành vi thiếu minh bạch bị bại lộ, cần sửa chữa sai lầm một cách thẳng thắn. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Bảy Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Bảy Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_57",
    "number": 57,
    "name": "Tám Kiếm",
    "englishName": "Eight of Swords",
    "image": "/cards/Swords08.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Gemini",
    "keywordsUpright": [
      "Năng lượng Kiếm",
      "Tám Kiếm",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Kiếm chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Tám Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Nhận ra rào cản chỉ là do tâm lý, phá vỡ định kiến tự áp đặt lên bản thân.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Tám Kiếm cảnh báo: Tìm thấy chìa khóa tự do, dám cất lên tiếng nói và thoát khỏi áp đặt.",
    "careerUpright": "Về sự nghiệp và tài chính: Nhận ra rào cản chỉ là do tâm lý, phá vỡ định kiến tự áp đặt lên bản thân. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Tìm thấy chìa khóa tự do, dám cất lên tiếng nói và thoát khỏi áp đặt. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Tám Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Tám Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "yes"
  },
  {
    "id": "card_58",
    "number": 58,
    "name": "Chín Kiếm",
    "englishName": "Nine of Swords",
    "image": "/cards/Swords09.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Gemini",
    "keywordsUpright": [
      "Năng lượng Kiếm",
      "Chín Kiếm",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Kiếm chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Chín Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Giải tỏa căng thẳng, đối diện với nỗi sợ và tìm kiếm giải pháp thực tế.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Chín Kiếm cảnh báo: Nỗi lo âu dần tan biến, ánh sáng hy vọng trở lại và bình tâm xử lý công việc.",
    "careerUpright": "Về sự nghiệp và tài chính: Giải tỏa căng thẳng, đối diện với nỗi sợ và tìm kiếm giải pháp thực tế. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Nỗi lo âu dần tan biến, ánh sáng hy vọng trở lại và bình tâm xử lý công việc. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Chín Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Chín Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_59",
    "number": 59,
    "name": "Mười Kiếm",
    "englishName": "Ten of Swords",
    "image": "/cards/Swords10.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Gemini",
    "keywordsUpright": [
      "Năng lượng Kiếm",
      "Mười Kiếm",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Kiếm chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Mười Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Chấm dứt hoàn toàn chuỗi ngày khó khăn, chạm đáy để chuẩn bị bật lên mạnh mẽ.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Mười Kiếm cảnh báo: Hồi sinh sau khủng hoảng, bài học đắt giá giúp bạn mạnh mẽ hơn gấp bội.",
    "careerUpright": "Về sự nghiệp và tài chính: Chấm dứt hoàn toàn chuỗi ngày khó khăn, chạm đáy để chuẩn bị bật lên mạnh mẽ. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Hồi sinh sau khủng hoảng, bài học đắt giá giúp bạn mạnh mẽ hơn gấp bội. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Mười Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Mười Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_60",
    "number": 60,
    "name": "Tiểu Đồng Kiếm",
    "englishName": "Page of Swords",
    "image": "/cards/Swords11.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Gemini, Libra, Aquarius",
    "keywordsUpright": [
      "Hình mẫu Tiểu Đồng",
      "Làm chủ Kiếm",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Tiểu Đồng Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Tư duy phản biện sắc bén, ham học hỏi và nhạy bén với thông tin thị trường.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Tiểu Đồng Kiếm cảnh báo: Ăn nói bộp chộp, phát ngôn thiếu suy nghĩ gây mất thiện cảm.",
    "careerUpright": "Về sự nghiệp và tài chính: Tư duy phản biện sắc bén, ham học hỏi và nhạy bén với thông tin thị trường. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Ăn nói bộp chộp, phát ngôn thiếu suy nghĩ gây mất thiện cảm. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Tiểu Đồng Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Tiểu Đồng Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_61",
    "number": 61,
    "name": "Hiệp Sĩ Kiếm",
    "englishName": "Knight of Swords",
    "image": "/cards/Swords12.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Gemini",
    "keywordsUpright": [
      "Hình mẫu Hiệp Sĩ",
      "Làm chủ Kiếm",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Hiệp Sĩ Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Hành động quyết liệt, tập trung cao độ và giải quyết triệt để vấn đề phức tạp.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hiệp Sĩ Kiếm cảnh báo: Hành động liều lĩnh mù quáng, gây tổn thương cho tập thể.",
    "careerUpright": "Về sự nghiệp và tài chính: Hành động quyết liệt, tập trung cao độ và giải quyết triệt để vấn đề phức tạp. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Hành động liều lĩnh mù quáng, gây tổn thương cho tập thể. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hiệp Sĩ Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hiệp Sĩ Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_62",
    "number": 62,
    "name": "Hoàng Hậu Kiếm",
    "englishName": "Queen of Swords",
    "image": "/cards/Swords13.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Libra",
    "keywordsUpright": [
      "Hình mẫu Hoàng Hậu",
      "Làm chủ Kiếm",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Hoàng Hậu Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Khách quan minh bạch, tư duy phân tích thượng thừa và giao tiếp thẳng thắn.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hoàng Hậu Kiếm cảnh báo: Cay nghiệt, phán xét quá khắt khe và thiếu sự thấu hiểu nhân sự.",
    "careerUpright": "Về sự nghiệp và tài chính: Khách quan minh bạch, tư duy phân tích thượng thừa và giao tiếp thẳng thắn. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Cay nghiệt, phán xét quá khắt khe và thiếu sự thấu hiểu nhân sự. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hoàng Hậu Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hoàng Hậu Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_63",
    "number": 63,
    "name": "Vua Kiếm",
    "englishName": "King of Swords",
    "image": "/cards/Swords14.png",
    "arcana": "minor",
    "suit": "swords",
    "element": "Khí (Tư duy & Chiến lược)",
    "zodiac": "Aquarius",
    "keywordsUpright": [
      "Hình mẫu Vua",
      "Làm chủ Kiếm",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Vua Kiếm đại diện cho Chiến lược tư duy, giải quyết xung đột, đàm phán hợp đồng và đối mặt thử thách. Năng lượng chủ đạo: Tư duy chiến lược gia, phán đoán công tâm và quyền lực chuyên môn tuyệt đối.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Vua Kiếm cảnh báo: Lạm dụng quyền lực, bảo thủ độc tài và áp đặt quan điểm phi lý.",
    "careerUpright": "Về sự nghiệp và tài chính: Tư duy chiến lược gia, phán đoán công tâm và quyền lực chuyên môn tuyệt đối. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Lạm dụng quyền lực, bảo thủ độc tài và áp đặt quan điểm phi lý. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Vua Kiếm: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Vua Kiếm muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_64",
    "number": 64,
    "name": "Át Tiền",
    "englishName": "Ace of Pentacles",
    "image": "/cards/Pentacles01.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Taurus, Virgo, Capricorn",
    "keywordsUpright": [
      "Khởi đầu mới",
      "Hạt giống Tiền",
      "Cơ hội vàng"
    ],
    "keywordsReversed": [
      "Bỏ lỡ thời cơ",
      "Chưa sẵn sàng",
      "Kế hoạch dang dở"
    ],
    "meaningUpright": "Lá Át Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Cơ hội tài chính mới, nhận việc làm tốt và đặt nền móng thịnh vượng vững chắc.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Át Tiền cảnh báo: Bỏ lỡ cơ hội đầu tư tốt, nền móng tài chính bấp bênh và chi tiêu thiếu tính toán.",
    "careerUpright": "Về sự nghiệp và tài chính: Cơ hội tài chính mới, nhận việc làm tốt và đặt nền móng thịnh vượng vững chắc. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Bỏ lỡ cơ hội đầu tư tốt, nền móng tài chính bấp bênh và chi tiêu thiếu tính toán. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Át Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Át Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_65",
    "number": 65,
    "name": "Hai Tiền",
    "englishName": "Two of Pentacles",
    "image": "/cards/Pentacles02.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Capricorn",
    "keywordsUpright": [
      "Năng lượng Tiền",
      "Hai Tiền",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Tiền chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Hai Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Cân bằng tài chính linh hoạt, quản lý nhiều dòng thu nhập và thích ứng khéo léo.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hai Tiền cảnh báo: Mất cân đối tài chính, xoay sở nợ nần chật vật và quá tải trách nhiệm.",
    "careerUpright": "Về sự nghiệp và tài chính: Cân bằng tài chính linh hoạt, quản lý nhiều dòng thu nhập và thích ứng khéo léo. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Mất cân đối tài chính, xoay sở nợ nần chật vật và quá tải trách nhiệm. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hai Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hai Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_66",
    "number": 66,
    "name": "Ba Tiền",
    "englishName": "Three of Pentacles",
    "image": "/cards/Pentacles03.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Capricorn",
    "keywordsUpright": [
      "Năng lượng Tiền",
      "Ba Tiền",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Tiền chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Ba Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Làm việc nhóm xuất sắc, khẳng định tay nghề chuyên môn và được đánh giá cao.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Ba Tiền cảnh báo: Bất hòa trong nhóm, tay nghề chưa đạt yêu cầu và thiếu tinh thần hợp tác.",
    "careerUpright": "Về sự nghiệp và tài chính: Làm việc nhóm xuất sắc, khẳng định tay nghề chuyên môn và được đánh giá cao. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Bất hòa trong nhóm, tay nghề chưa đạt yêu cầu và thiếu tinh thần hợp tác. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Ba Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Ba Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_67",
    "number": 67,
    "name": "Bốn Tiền",
    "englishName": "Four of Pentacles",
    "image": "/cards/Pentacles04.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Capricorn",
    "keywordsUpright": [
      "Năng lượng Tiền",
      "Bốn Tiền",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Tiền chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Bốn Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Bảo toàn vốn, quản lý ngân sách cẩn trọng và giữ vững thành quả tích lũy.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Bốn Tiền cảnh báo: Keo kiệt bủn xỉn quá mức, sợ mất tiền đến mức không dám đầu tư phát triển.",
    "careerUpright": "Về sự nghiệp và tài chính: Bảo toàn vốn, quản lý ngân sách cẩn trọng và giữ vững thành quả tích lũy. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Keo kiệt bủn xỉn quá mức, sợ mất tiền đến mức không dám đầu tư phát triển. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Bốn Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Bốn Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "maybe"
  },
  {
    "id": "card_68",
    "number": 68,
    "name": "Năm Tiền",
    "englishName": "Five of Pentacles",
    "image": "/cards/Pentacles05.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Taurus",
    "keywordsUpright": [
      "Năng lượng Tiền",
      "Năm Tiền",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Tiền chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Năm Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Bài học vượt khó tạm thời, tìm kiếm nguồn hỗ trợ tài chính và tái cơ cấu chi tiêu.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Năm Tiền cảnh báo: Khó khăn tài chính dần qua, tìm thấy lối thoát và phục hồi sinh kế.",
    "careerUpright": "Về sự nghiệp và tài chính: Bài học vượt khó tạm thời, tìm kiếm nguồn hỗ trợ tài chính và tái cơ cấu chi tiêu. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Khó khăn tài chính dần qua, tìm thấy lối thoát và phục hồi sinh kế. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Năm Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Năm Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "no",
    "yesNoReversed": "yes"
  },
  {
    "id": "card_69",
    "number": 69,
    "name": "Sáu Tiền",
    "englishName": "Six of Pentacles",
    "image": "/cards/Pentacles06.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Taurus",
    "keywordsUpright": [
      "Năng lượng Tiền",
      "Sáu Tiền",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Tiền chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Sáu Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Được thưởng xứng đáng, nhận sự đầu tư quý báu và chia sẻ lợi ích công bằng.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Sáu Tiền cảnh báo: Bất công trong chia sẻ lợi ích, nợ nần dây dưa hoặc lòng tốt bị lợi dụng.",
    "careerUpright": "Về sự nghiệp và tài chính: Được thưởng xứng đáng, nhận sự đầu tư quý báu và chia sẻ lợi ích công bằng. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Bất công trong chia sẻ lợi ích, nợ nần dây dưa hoặc lòng tốt bị lợi dụng. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Sáu Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Sáu Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_70",
    "number": 70,
    "name": "Bảy Tiền",
    "englishName": "Seven of Pentacles",
    "image": "/cards/Pentacles07.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Taurus",
    "keywordsUpright": [
      "Năng lượng Tiền",
      "Bảy Tiền",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Tiền chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Bảy Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Đánh giá lại quá trình đầu tư, kiên nhẫn đợi ngày gặt hái thành quả lâu dài.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Bảy Tiền cảnh báo: Thiếu kiên nhẫn, đầu tư vào nơi không có tiềm năng và thất vọng vì tiến độ.",
    "careerUpright": "Về sự nghiệp và tài chính: Đánh giá lại quá trình đầu tư, kiên nhẫn đợi ngày gặt hái thành quả lâu dài. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Thiếu kiên nhẫn, đầu tư vào nơi không có tiềm năng và thất vọng vì tiến độ. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Bảy Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Bảy Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "maybe",
    "yesNoReversed": "no"
  },
  {
    "id": "card_71",
    "number": 71,
    "name": "Tám Tiền",
    "englishName": "Eight of Pentacles",
    "image": "/cards/Pentacles08.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Virgo",
    "keywordsUpright": [
      "Năng lượng Tiền",
      "Tám Tiền",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Tiền chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Tám Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Mài giũa tay nghề tỉ mỉ, nâng cao chuyên môn và chăm chỉ tạo ra chất lượng cao.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Tám Tiền cảnh báo: Làm việc cẩu thả, thiếu tập trung vào chất lượng hoặc cảm thấy chán nản tay nghề.",
    "careerUpright": "Về sự nghiệp và tài chính: Mài giũa tay nghề tỉ mỉ, nâng cao chuyên môn và chăm chỉ tạo ra chất lượng cao. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Làm việc cẩu thả, thiếu tập trung vào chất lượng hoặc cảm thấy chán nản tay nghề. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Tám Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Tám Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_72",
    "number": 72,
    "name": "Chín Tiền",
    "englishName": "Nine of Pentacles",
    "image": "/cards/Pentacles09.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Virgo",
    "keywordsUpright": [
      "Năng lượng Tiền",
      "Chín Tiền",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Tiền chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Chín Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Độc lập tài chính, tận hưởng thành quả sung túc từ chính nỗ lực tự thân.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Chín Tiền cảnh báo: Bất an về tài chính dù có thu nhập, phụ thuộc vào vật chất hoặc bị cô lập.",
    "careerUpright": "Về sự nghiệp và tài chính: Độc lập tài chính, tận hưởng thành quả sung túc từ chính nỗ lực tự thân. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Bất an về tài chính dù có thu nhập, phụ thuộc vào vật chất hoặc bị cô lập. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Chín Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Chín Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_73",
    "number": 73,
    "name": "Mười Tiền",
    "englishName": "Ten of Pentacles",
    "image": "/cards/Pentacles10.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Virgo",
    "keywordsUpright": [
      "Năng lượng Tiền",
      "Mười Tiền",
      "Cơ hội phát triển"
    ],
    "keywordsReversed": [
      "Tiền chiều ngược",
      "Thử thách cần vượt qua",
      "Điều chỉnh phương án"
    ],
    "meaningUpright": "Lá Mười Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Thịnh vượng bền vững, xây dựng di sản nghề nghiệp và gia tài tài chính lâu đời.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Mười Tiền cảnh báo: Tranh chấp tài sản thừa kế, rủi ro tài chính gia đình hoặc đầu tư mạo hiểm thua lỗ.",
    "careerUpright": "Về sự nghiệp và tài chính: Thịnh vượng bền vững, xây dựng di sản nghề nghiệp và gia tài tài chính lâu đời. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Tranh chấp tài sản thừa kế, rủi ro tài chính gia đình hoặc đầu tư mạo hiểm thua lỗ. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Mười Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Mười Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_74",
    "number": 74,
    "name": "Tiểu Đồng Tiền",
    "englishName": "Page of Pentacles",
    "image": "/cards/Pentacles11.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Taurus, Virgo, Capricorn",
    "keywordsUpright": [
      "Hình mẫu Tiểu Đồng",
      "Làm chủ Tiền",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Tiểu Đồng Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Người học việc chăm chỉ, ham học hỏi kỹ năng thực tế và quản lý tiền bạc tốt.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Tiểu Đồng Tiền cảnh báo: Lười biếng, thiếu mục tiêu thực tế và phung phí tiền bạc vào việc vô bổ.",
    "careerUpright": "Về sự nghiệp và tài chính: Người học việc chăm chỉ, ham học hỏi kỹ năng thực tế và quản lý tiền bạc tốt. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Lười biếng, thiếu mục tiêu thực tế và phung phí tiền bạc vào việc vô bổ. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Tiểu Đồng Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Tiểu Đồng Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_75",
    "number": 75,
    "name": "Hiệp Sĩ Tiền",
    "englishName": "Knight of Pentacles",
    "image": "/cards/Pentacles12.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Capricorn",
    "keywordsUpright": [
      "Hình mẫu Hiệp Sĩ",
      "Làm chủ Tiền",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Hiệp Sĩ Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Tận tụy đáng tin cậy, làm việc có phương pháp và từng bước tích lũy của cải.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hiệp Sĩ Tiền cảnh báo: Cứng nhắc trì trệ, bảo thủ không chịu đổi mới quy trình làm việc.",
    "careerUpright": "Về sự nghiệp và tài chính: Tận tụy đáng tin cậy, làm việc có phương pháp và từng bước tích lũy của cải. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Cứng nhắc trì trệ, bảo thủ không chịu đổi mới quy trình làm việc. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hiệp Sĩ Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hiệp Sĩ Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_76",
    "number": 76,
    "name": "Hoàng Hậu Tiền",
    "englishName": "Queen of Pentacles",
    "image": "/cards/Pentacles13.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Virgo",
    "keywordsUpright": [
      "Hình mẫu Hoàng Hậu",
      "Làm chủ Tiền",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Hoàng Hậu Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Quản trị thực tiễn khéo léo, kiến tạo môi trường an tâm và ổn định tài chính.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Hoàng Hậu Tiền cảnh báo: Ghen tị vật chất, chi tiêu hoang phí để thể hiện hoặc bỏ bê quản lý thực tế.",
    "careerUpright": "Về sự nghiệp và tài chính: Quản trị thực tiễn khéo léo, kiến tạo môi trường an tâm và ổn định tài chính. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Ghen tị vật chất, chi tiêu hoang phí để thể hiện hoặc bỏ bê quản lý thực tế. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Hoàng Hậu Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Hoàng Hậu Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  },
  {
    "id": "card_77",
    "number": 77,
    "name": "Vua Tiền",
    "englishName": "King of Pentacles",
    "image": "/cards/Pentacles14.png",
    "arcana": "minor",
    "suit": "pentacles",
    "element": "Đất (Tài chính & Thực tế)",
    "zodiac": "Taurus",
    "keywordsUpright": [
      "Hình mẫu Vua",
      "Làm chủ Tiền",
      "Năng lực lãnh đạo"
    ],
    "keywordsReversed": [
      "Thách thức phong cách",
      "Cần khiêm tốn",
      "Kiểm soát cảm xúc"
    ],
    "meaningUpright": "Lá Vua Tiền đại diện cho Tài chính, thu nhập, đầu tư, kỹ năng thực hành và sự ổn định nghề nghiệp lâu dài. Năng lượng chủ đạo: Bậc thầy kinh doanh, thủ lĩnh tài chính thịnh vượng và bảo chứng thành công bền vững.",
    "meaningReversed": "Khi xuất hiện ở chiều ngược, Vua Tiền cảnh báo: Tham lam mù quáng, độc đoán kiểm soát tiền bạc và đánh mất uy tín kinh doanh.",
    "careerUpright": "Về sự nghiệp và tài chính: Bậc thầy kinh doanh, thủ lĩnh tài chính thịnh vượng và bảo chứng thành công bền vững. Bạn đang đứng trước cơ hội thuận lợi để củng cố vị thế và gia tăng thu nhập nếu kiên định với kế hoạch đề ra.",
    "careerReversed": "Về mặt thử thách công việc: Tham lam mù quáng, độc đoán kiểm soát tiền bạc và đánh mất uy tín kinh doanh. Hãy bình tĩnh rà soát lại hợp đồng, quản lý dòng tiền và tránh đưa ra quyết định khi tâm lý chưa ổn định.",
    "careerAdvice": "Vận dụng trí tuệ của Vua Tiền: chú trọng vào giải pháp thực tế, giữ thái độ chuyên nghiệp và lắng nghe ý kiến đóng góp từ tập thể.",
    "reflectionQuestion": "Bài học lớn nhất mà lá Vua Tiền muốn gửi gắm vào chặng đường sự nghiệp hiện tại của bạn là gì?",
    "yesNo": "yes",
    "yesNoReversed": "no"
  }
];

/**
 * Rút ngẫu nhiên N lá bài từ bộ 78 lá với chiều thuận/ngược
 */
export function drawCareerTarotCards(count: number, allowReversed = true): { card: CareerTarotCard; isReversed: boolean }[] {
  const shuffled = [...CAREER_TAROT_DECK].sort(() => Math.random() - 0.5);
  const selected = shuffled.slice(0, count);
  return selected.map((card) => ({
    card,
    isReversed: allowReversed ? Math.random() < 0.35 : false
  }));
}
