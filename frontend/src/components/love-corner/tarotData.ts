/**
 * Tarot Data - 22 Major Arcana (Bộ Ẩn Chính)
 * Nguồn tham khảo: repo_add/tarot (Rider-Waite-Smith trong phạm vi công cộng, bản quyền diễn giải tiếng Việt MIT License)
 * Thiết kế tinh giản, văn phong ấm áp, tâm lý và xây dựng; không phán xét hay mê tín.
 */

export interface TarotCard {
  id: string;
  number: number;
  romanNumeral: string;
  name: string;
  englishName: string;
  image: string;
  keywords: string;
  loveMeaning: string;
  advice: string;
  question: string;
  singleAdvice: string;
  coupleAdvice: string;
}

export type TarotSpreadMode = 'single' | 'three';

export interface TarotTopic {
  id: string;
  label: string;
  subtitle: string;
}

export const TAROT_TOPICS: TarotTopic[] = [
  { id: 'overview', label: 'Tổng quan tình cảm', subtitle: 'Lắng nghe năng lượng và nhịp điệu tình duyên hiện tại' },
  { id: 'single', label: 'Người độc thân', subtitle: 'Khám phá sự sẵn sàng và thông điệp mở lòng' },
  { id: 'couple', label: 'Cặp đôi đang yêu', subtitle: 'Thấu hiểu đối phương và nuôi dưỡng sự đồng điệu' },
  { id: 'growth', label: 'Gỡ rối & Chữa lành', subtitle: 'Khoảng lặng để nhìn nhận cảm xúc chân thực' }
];

export const THREE_CARD_POSITIONS = [
  { index: 0, title: 'Hiện tại & Bản thân', subtitle: 'Năng lượng và cảm xúc thật trong lòng bạn' },
  { index: 1, title: 'Đối phương & Tác động', subtitle: 'Góc nhìn của người ấy và ảnh hưởng xung quanh' },
  { index: 2, title: 'Lời khuyên & Chuyển hóa', subtitle: 'Hành động nhỏ giúp tình cảm thêm bền vững' }
];

export const CARD_COVER_IMAGE = '/picture/tarot/Cover.jpg';

export const MAJOR_ARCANA: TarotCard[] = [
  {
    id: '00_Fool',
    number: 0,
    romanNumeral: '0',
    name: 'Kẻ Khờ',
    englishName: 'The Fool',
    image: '/picture/tarot/00_Fool.jpg',
    keywords: 'Khởi đầu mới · Tin tưởng · Tự do',
    loveMeaning: 'Một luồng gió mới đang thổi vào đời sống tình cảm của bạn. Bạn không cần phải đoán trước mọi bước đi; một trái tim cởi mở và không định kiến sẽ mang đến những rung cảm bất ngờ.',
    advice: 'Hãy cho phép bản thân được hồn nhiên một chút, đừng để những kinh nghiệm cũ khép chặt cánh cửa tương lai.',
    question: 'Nếu bớt sợ tổn thương, bạn sẽ bước bước đầu tiên nào cho tình cảm của mình?',
    singleAdvice: 'Hãy mở rộng vòng tròn giao tiếp và tham gia những trải nghiệm mới mẻ mà bạn chưa từng thử.',
    coupleAdvice: 'Cùng nhau tạo nên một bất ngờ nhỏ hoặc thử một địa điểm hẹn hò hoàn toàn mới để hâm nóng cảm xúc.'
  },
  {
    id: '01_Magician',
    number: 1,
    romanNumeral: 'I',
    name: 'Nhà Ảo Thuật',
    englishName: 'The Magician',
    image: '/picture/tarot/01_Magician.jpg',
    keywords: 'Chủ động · Tiềm năng · Sáng tạo',
    loveMeaning: 'Bạn đang nắm giữ mọi chất liệu cần thiết để tạo nên một mối quan hệ hạnh phúc: sự tự tin, khiếu nói chuyện và sức cuốn hút tự nhiên.',
    advice: 'Biến những suy nghĩ thành hành động cụ thể; đừng chỉ chờ đợi đối phương lên tiếng trước.',
    question: 'Điều gì bạn đã có sẵn nhưng chưa thực sự thể hiện với người ấy?',
    singleAdvice: 'Chủ động gửi một tin nhắn hoặc bắt chuyện, sức hút tự nhiên của bạn đang ở phong độ tốt nhất.',
    coupleAdvice: 'Dùng sự sáng tạo để làm mới cuộc hẹn, cùng nấu ăn hoặc chia sẻ một dự định tương lai.'
  },
  {
    id: '02_High_Priestess',
    number: 2,
    romanNumeral: 'II',
    name: 'Nữ Tư Tế',
    englishName: 'The High Priestess',
    image: '/picture/tarot/02_High_Priestess.jpg',
    keywords: 'Trực giác · Tĩnh lặng · Thấu cảm',
    loveMeaning: 'Có những điều trong mối quan hệ không cần nói thành lời mà bạn đã cảm nhận được. Sự tinh tế và khoảng lặng lắng nghe sẽ soi sáng những băn khoăn.',
    advice: 'Lắng nghe cảm giác đầu tiên trong lòng trước khi vội vàng tìm kiếm lời khuyên từ bên ngoài.',
    question: 'Trực giác đang mách bảo bạn điều gì về mối quan hệ này?',
    singleAdvice: 'Hiểu rõ giá trị của bản thân khi ở một mình; đừng vội bước vào một mối quan hệ chỉ vì cô đơn.',
    coupleAdvice: 'Dành cho nhau một buổi tối yên tĩnh, không điện thoại, chỉ có sự hiện diện và lắng nghe chân thành.'
  },
  {
    id: '03_Empress',
    number: 3,
    romanNumeral: 'III',
    name: 'Hoàng Hậu',
    englishName: 'The Empress',
    image: '/picture/tarot/03_Empress.jpg',
    keywords: 'Nuôi dưỡng · Phong phú · Dịu dàng',
    loveMeaning: 'Tình yêu đang nở hoa khi được chăm sóc bằng sự dịu dàng và tôn trọng. Đây là thời điểm tuyệt vời để đón nhận sự ấm áp và trao đi tình cảm không toan tính.',
    advice: 'Tạo ra không gian dễ chịu, thoải mái cho cả hai cùng cảm thấy được chở che và yêu thương.',
    question: 'Bạn có thể chăm sóc bản thân và người ấy tốt hơn ở điểm nào hôm nay?',
    singleAdvice: 'Nuôi dưỡng tình yêu thương với chính mình; sự tự tin rạng rỡ từ bên trong sẽ thu hút người đồng điệu.',
    coupleAdvice: 'Bày tỏ sự quan tâm qua những cử chỉ chăm sóc cụ thể: một món quà nhỏ, một bữa ăn ngon hoặc lời khen chân thành.'
  },
  {
    id: '04_Emperor',
    number: 4,
    romanNumeral: 'IV',
    name: 'Hoàng Đế',
    englishName: 'The Emperor',
    image: '/picture/tarot/04_Emperor.jpg',
    keywords: 'Vững vàng · Ranh giới · Trách nhiệm',
    loveMeaning: 'Mối quan hệ cần sự ổn định và cam kết rõ ràng. Sự tin cậy đến từ việc cả hai luôn giữ lời hứa và tạo nên điểm tựa an toàn cho nhau.',
    advice: 'Thiết lập những ranh giới lành mạnh và giao tiếp thẳng thắn về mong muốn dài hạn.',
    question: 'Điều gì giúp bạn cảm thấy được an toàn và tôn trọng nhất trong tình yêu?',
    singleAdvice: 'Xác định rõ những tiêu chuẩn quan trọng không thể thỏa hiệp trong một người bạn đời.',
    coupleAdvice: 'Thẳng thắn trao đổi về các mục tiêu chung và kế hoạch tương lai để cả hai cùng an tâm.'
  },
  {
    id: '05_Hierophant',
    number: 5,
    romanNumeral: 'V',
    name: 'Giáo Hoàng',
    englishName: 'The Hierophant',
    image: '/picture/tarot/05_Hierophant.jpg',
    keywords: 'Giá trị chung · Thấu hiểu · Cam kết',
    loveMeaning: 'Mối quan hệ phát triển bền vững khi hai bạn chia sẻ những giá trị sống tương đồng và tôn trọng truyền thống, gia đình của nhau.',
    advice: 'Tìm điểm chung trong quan điểm sống thay vì chỉ chú trọng vào sự thu hút bề ngoài.',
    question: 'Giá trị đạo đức hay lối sống nào là nền tảng cốt lõi kết nối hai bạn?',
    singleAdvice: 'Tìm kiếm người bạn đời chia sẻ cùng nhân sinh quan và lý tưởng sống.',
    coupleAdvice: 'Xây dựng những thói quen hẹn hò hoặc nghi thức nhỏ riêng biệt cho hai người.'
  },
  {
    id: '06_Lovers',
    number: 6,
    romanNumeral: 'VI',
    name: 'Người Tình',
    englishName: 'The Lovers',
    image: '/picture/tarot/06_Lovers.jpg',
    keywords: 'Đồng điệu · Lựa chọn · Rung động',
    loveMeaning: 'Sự kết nối sâu sắc từ cả thể xác lẫn tâm hồn. Lá bài báo hiệu một khoảnh khắc thăng hoa trong tình yêu hoặc một lựa chọn quan trọng bắt nguồn từ trái tim.',
    advice: 'Hãy thành thật với chính cảm xúc của mình; chọn điều bạn thật sự khao khát chứ không phải điều người khác mong đợi.',
    question: 'Lựa chọn nào sẽ đưa bạn đến gần nhất với sự chân thành trong tình yêu?',
    singleAdvice: 'Một mối duyên sâu sắc có thể đang đến gần; hãy sẵn sàng mở lòng đón nhận.',
    coupleAdvice: 'Dành trọn sự chú ý cho nhau, tái khẳng định tình cảm và lý do hai bạn đã chọn nhau.'
  },
  {
    id: '07_Chariot',
    number: 7,
    romanNumeral: 'VII',
    name: 'Cỗ Xe',
    englishName: 'The Chariot',
    image: '/picture/tarot/07_Chariot.jpg',
    keywords: 'Tiến bước · Ý chí · Vượt thử thách',
    loveMeaning: 'Tình yêu đòi hỏi nỗ lực kiên trì để vượt qua những khác biệt hoặc trở ngại bên ngoài. Khi cả hai cùng chung chí hướng, không khó khăn nào là không thể vượt qua.',
    advice: 'Tập trung năng lượng vào mục tiêu gìn giữ tình cảm, kiểm soát cảm xúc bộc phát khi tranh luận.',
    question: 'Thử thách nào hai bạn đang đối mặt và làm sao để cùng nhau vượt qua?',
    singleAdvice: 'Quyết đoán theo đuổi hạnh phúc; sự chủ động và tự tin sẽ đưa bạn tới kết quả tốt đẹp.',
    coupleAdvice: 'Đồng lòng giải quyết một khúc mắc đang tồn tại thay vì né tránh hoặc đùn đẩy.'
  },
  {
    id: '08_Strength',
    number: 8,
    romanNumeral: 'VIII',
    name: 'Sức Mạnh',
    englishName: 'Strength',
    image: '/picture/tarot/08_Strength.jpg',
    keywords: 'Dịu dàng · Kiên nhẫn · Nội lực',
    loveMeaning: 'Sức mạnh lớn nhất trong tình yêu là sự thấu hiểu và lòng bao dung. Những lúc đối phương nóng giận, sự dịu dàng và bình tĩnh của bạn sẽ là liều thuốc xoa dịu tốt nhất.',
    advice: 'Dùng tình cảm và sự kiên nhẫn để đối thoại, tránh tranh cãi hơn thua hay áp đặt.',
    question: 'Bạn có thể kiên nhẫn hơn với điều gì ở người mình thương?',
    singleAdvice: 'Yêu thương và chấp nhận mọi khía cạnh của bản thân, lòng can đảm sẽ giúp bạn bước qua nỗi sợ cũ.',
    coupleAdvice: 'Lắng nghe đối phương bằng sự đồng cảm thay vì phản ứng ngay khi có bất đồng ý kiến.'
  },
  {
    id: '09_Hermit',
    number: 9,
    romanNumeral: 'IX',
    name: 'Ẩn Sĩ',
    englishName: 'The Hermit',
    image: '/picture/tarot/09_Hermit.jpg',
    keywords: 'Chiêm nghiệm · Khoảng lặng · Tự thấu',
    loveMeaning: 'Đôi khi ta cần một khoảng lùi yên tĩnh để nhìn nhận lại bản thân và mối quan hệ. Yêu một người không có nghĩa là đánh mất đi không gian riêng của mỗi người.',
    advice: 'Cho bản thân và đối phương thời gian thở; một chút khoảng cách hợp lý sẽ làm rõ giá trị của nhau.',
    question: 'Nếu ở một mình trong yên lặng, điều gì bạn thật sự muốn chia sẻ với đối phương?',
    singleAdvice: 'Tận hưởng trọn vẹn khoảng thời gian độc thân để hiểu rõ mình là ai và mình cần gì.',
    coupleAdvice: 'Tôn trọng không gian riêng tư và sở thích cá nhân của người ấy mà không cảm thấy xa cách.'
  },
  {
    id: '10_Wheel_of_Fortune',
    number: 10,
    romanNumeral: 'X',
    name: 'Bánh Xe Số Phận',
    englishName: 'Wheel of Fortune',
    image: '/picture/tarot/10_Wheel_of_Fortune.jpg',
    keywords: 'Cơ duyên · Chuyển biến · Đổi thay',
    loveMeaning: 'Mọi mối quan hệ đều có những chu kỳ thăng trầm tự nhiên. Một bước ngoặt tích cực đang đến, hãy thả lỏng và đón nhận những chuyển biến mới với tâm thế tích cực.',
    advice: 'Thích nghi linh hoạt với hoàn cảnh; điều quan trọng là cách hai bạn cùng nhau ứng phó trước những đổi thay.',
    question: 'Bạn có thể đón nhận điều gì bất ngờ trong chuyện tình cảm với nụ cười?',
    singleAdvice: 'Hãy mở lòng với những cuộc gặp gỡ tình cờ, duyên lành thường đến vào lúc bạn ít ngờ tới nhất.',
    coupleAdvice: 'Xem những ngày trầm lặng như một nốt nghỉ để chuẩn bị cho giai đoạn ngọt ngào tiếp theo.'
  },
  {
    id: '11_Justice',
    number: 11,
    romanNumeral: 'XI',
    name: 'Công Lý',
    englishName: 'Justice',
    image: '/picture/tarot/11_Justice.jpg',
    keywords: 'Công bằng · Chân thật · Cân bằng',
    loveMeaning: 'Một tình yêu lành mạnh luôn cần sự bình đẳng: cho đi và nhận lại cân bằng. Sự minh bạch và trung thực là chìa khóa để xây dựng lòng tin lâu dài.',
    advice: 'Tách biệt cảm xúc nhất thời khỏi sự thật khách quan; đối xử với người ấy công bằng như cách bạn muốn được đối xử.',
    question: 'Mối quan hệ của hai bạn đã có sự cân bằng về công sức và sự quan tâm chưa?',
    singleAdvice: 'Thành thật về cảm xúc và kỳ vọng của bản thân ngay từ những buổi trò chuyện đầu tiên.',
    coupleAdvice: 'Cùng ngồi lại chia sẻ thẳng thắn về những trách nhiệm chung và giải tỏa hiểu lầm nhỏ.'
  },
  {
    id: '12_Hanged_Man',
    number: 12,
    romanNumeral: 'XII',
    name: 'Người Treo Ngược',
    englishName: 'The Hanged Man',
    image: '/picture/tarot/12_Hanged_Man.jpg',
    keywords: 'Góc nhìn mới · Buông bỏ · Chậm lại',
    loveMeaning: 'Càng cố thúc ép hay đòi hỏi câu trả lời ngay lập tức, bạn càng dễ thấy bế tắc. Hãy đổi góc nhìn và chấp nhận tạm dừng một nhịp; sự nhẫn nại sẽ mang lại sự sáng suốt.',
    advice: 'Thử đặt mình vào hoàn cảnh và cảm xúc của đối phương để hiểu vì sao họ phản ứng như vậy.',
    question: 'Điều gì sẽ xảy ra nếu bạn không cố gắng kiểm soát kết quả của mối quan hệ này?',
    singleAdvice: 'Đừng sốt ruột vì tiến độ tình cảm; thời gian chờ đợi là cơ hội hoàn thiện bản thân.',
    coupleAdvice: 'Tạm gác lại một tranh luận căng thẳng, cho nhau thời gian bình tâm trước khi tiếp tục.'
  },
  {
    id: '13_Death',
    number: 13,
    romanNumeral: 'XIII',
    name: 'Cái Chết',
    englishName: 'Death',
    image: '/picture/tarot/13_Death.jpg',
    keywords: 'Khép lại · Tái sinh · Đổi mới',
    loveMeaning: 'Không mang ý nghĩa đen tối, lá bài này tượng trưng cho sự khép lại một giai đoạn cũ để mở đường cho sự tái sinh. Đó có thể là buông bỏ thói quen xấu, hoặc kết thúc một nỗi đau đã qua.',
    advice: 'Dũng cảm nói lời tạm biệt với những gì không còn lành mạnh để đón nhận một chương tình cảm mới mẻ hơn.',
    question: 'Thói quen hoặc suy nghĩ cũ nào trong tình yêu bạn sẵn sàng buông bỏ ngay lúc này?',
    singleAdvice: 'Khép lại hoàn toàn bóng hình người cũ để trái tim có chỗ đón nhận người xứng đáng.',
    coupleAdvice: 'Bỏ qua một lỗi lầm trong quá khứ và cùng nhau thiết lập một cách tương tác mới ấm áp hơn.'
  },
  {
    id: '14_Temperance',
    number: 14,
    romanNumeral: 'XIV',
    name: 'Tiết Chế',
    englishName: 'Temperance',
    image: '/picture/tarot/14_Temperance.jpg',
    keywords: 'Hòa hợp · Kiên nhẫn · Chữa lành',
    loveMeaning: 'Sự hòa quyện êm dịu giữa hai tâm hồn. Tình cảm không cần phải quá ồn ào hay kịch tính; sự bình yên, thấu cảm và nhịp điệu hài hòa mới là điều nuôi dưỡng trái tim dài lâu.',
    advice: 'Duy trì sự giao tiếp nhẹ nhàng, dung hòa những sở thích khác biệt bằng sự tôn trọng lẫn nhau.',
    question: 'Làm thế nào để hai bạn cùng cảm thấy nhẹ nhõm và an yên hơn khi ở bên nhau?',
    singleAdvice: 'Tìm kiếm sự cân bằng giữa công việc, đam mê cá nhân và mong muốn tìm kiếm bạn đời.',
    coupleAdvice: 'Cùng thực hiện một hoạt động thư giãn nhẹ nhàng: đi dạo, uống trà hoặc trò chuyện bên nhau.'
  },
  {
    id: '15_Devil',
    number: 15,
    romanNumeral: 'XV',
    name: 'Ác Quỷ',
    englishName: 'The Devil',
    image: '/picture/tarot/15_Devil.jpg',
    keywords: 'Ràng buộc · Nhận diện · Tự do',
    loveMeaning: 'Lá bài nhắc nhở về sự phụ thuộc cảm xúc quá mức, tính sở hữu hoặc những vòng lặp độc hại. Nhận diện được sợi dây vô hình đang trói buộc bạn chính là bước đầu tiên để tự giải phóng.',
    advice: 'Tự hỏi bạn đang yêu vì tình cảm chân thành hay vì nỗi sợ bị bỏ rơi và thói quen kiểm soát.',
    question: 'Điều gì đang khiến bạn cảm thấy ngột ngạt hoặc lệ thuộc trong tình cảm?',
    singleAdvice: 'Cảnh giác với những mối quan hệ có dấu hiệu thao túng tâm lý hoặc quá vội vàng.',
    coupleAdvice: 'Cho nhau quyền được tự chủ và tôn trọng tự do cá nhân, tình yêu dựa trên sự tin tưởng.'
  },
  {
    id: '16_Tower',
    number: 16,
    romanNumeral: 'XVI',
    name: 'Tòa Tháp',
    englishName: 'The Tower',
    image: '/picture/tarot/16_Tower.jpg',
    keywords: 'Thức tỉnh · Sự thật · Xây dựng lại',
    loveMeaning: 'Một sự thật bất ngờ hoặc một cuộc tranh luận có thể làm rung chuyển cấu trúc quen thuộc. Dù gây bất an lúc đầu, sự thật này sẽ giúp hai bạn phá bỏ vỏ bọc giả tạo để xây lại trên nền móng vững chắc hơn.',
    advice: 'Đối diện thẳng thắn với vấn đề thay vì trốn tránh; sự đổ vỡ của những ảo tưởng là cơ hội để bắt đầu thật lòng.',
    question: 'Sự thật nào bạn cần can đảm gọi tên để mối quan hệ có thể tiến triển lành mạnh?',
    singleAdvice: 'Giải phóng những ảo tưởng phi thực tế về một hình mẫu hoàn hảo không tì vết.',
    coupleAdvice: 'Cùng nhau giải quyết triệt để khúc mắc gốc rễ thay vì chỉ xoa dịu bề mặt.'
  },
  {
    id: '17_Star',
    number: 17,
    romanNumeral: 'XVII',
    name: 'Ngôi Sao',
    englishName: 'The Star',
    image: '/picture/tarot/17_Star.jpg',
    keywords: 'Hy vọng · Chữa lành · Niềm tin',
    loveMeaning: 'Sau cơn mưa trời lại sáng. Lá bài mang đến năng lượng của sự chữa lành, niềm tin và hy vọng trong trẻo. Trái tim bạn đang dần hồi phục và sẵn sàng yêu thương một lần nữa.',
    advice: 'Giữ vững niềm tin vào những điều tốt đẹp; sự chân thành và lạc quan của bạn sẽ được đền đáp xứng đáng.',
    question: 'Niềm hy vọng đẹp đẽ nào bạn đang ấp ủ cho tương lai tình cảm của mình?',
    singleAdvice: 'Hãy tự tin vào tương lai tươi sáng; người có cùng tần số rung động tích cực sẽ tìm đến bạn.',
    coupleAdvice: 'Chia sẻ những ước mơ lớn cùng nhau và hỗ trợ đối phương biến ước mơ thành hiện thực.'
  },
  {
    id: '18_Moon',
    number: 18,
    romanNumeral: 'XVIII',
    name: 'Mặt Trăng',
    englishName: 'The Moon',
    image: '/picture/tarot/18_Moon.jpg',
    keywords: 'Cảm xúc · Trực giác · Giải tỏa mơ hồ',
    loveMeaning: 'Những nỗi bất an mơ hồ hoặc suy đoán có thể đang làm bạn lo lắng hơn mức cần thiết. Hãy phân biệt rõ giữa cảm xúc suy diễn và những việc thực sự xảy ra.',
    advice: 'Đừng đưa ra quyết định quan trọng khi tâm trạng đang bất an; hãy đợi mọi chuyện rõ ràng hơn.',
    question: 'Bạn đang lo lắng vì sự thật có thật, hay vì nỗi sợ trong tâm trí mình tự vẽ ra?',
    singleAdvice: 'Tìm hiểu kỹ đối phương qua hành động thực tế thay vì vội vã tin vào những lời hứa hẹn ban đầu.',
    coupleAdvice: 'Nhẹ nhàng hỏi đối phương về những băn khoăn thay vì im lặng để nỗi nghi ngờ lớn dần.'
  },
  {
    id: '19_Sun',
    number: 19,
    romanNumeral: 'XIX',
    name: 'Mặt Trời',
    englishName: 'The Sun',
    image: '/picture/tarot/19_Sun.jpg',
    keywords: 'Rạng rỡ · Hạnh phúc · Rõ ràng',
    loveMeaning: 'Năng lượng tuyệt vời nhất của bộ bài. Sự ấm áp, niềm vui thuần khiết và sự rõ ràng tràn ngập chuyện tình cảm. Hai bạn tìm thấy tiếng cười, sự thấu hiểu và hạnh phúc giản dị bên nhau.',
    advice: 'Hãy tận hưởng trọn vẹn từng khoảnh khắc ngọt ngào hiện tại và lan tỏa niềm vui đến người mình yêu.',
    question: 'Điều nhỏ bé nào bên người ấy khiến bạn cảm thấy ấm áp và biết ơn nhất hôm nay?',
    singleAdvice: 'Tỏa sáng với chính con người thật của bạn; nụ cười và năng lượng tích cực là nam châm hút tình duyên.',
    coupleAdvice: 'Lên kế hoạch cho một buổi hẹn ngoài trời, đón ánh nắng hoặc cùng nhau tham gia hoạt động vui tươi.'
  },
  {
    id: '20_Judgement',
    number: 20,
    romanNumeral: 'XX',
    name: 'Phán Xét',
    englishName: 'Judgement',
    image: '/picture/tarot/20_Judgement.jpg',
    keywords: 'Thức tỉnh · Quyết định · Tha thứ',
    loveMeaning: 'Thời điểm để nhìn lại chặng đường đã qua với sự bao dung và đưa ra quyết định dứt khoát. Sự thức tỉnh giúp bạn tha thứ cho những lỗi lầm cũ và bước sang một trang mới với tâm thế trưởng thành.',
    advice: 'Lắng nghe tiếng gọi sâu thẳm từ trái tim; đừng để sự ngại ngần làm chậm lại bước tiến của bạn.',
    question: 'Bài học quý giá nào từ quá khứ đã giúp bạn trưởng thành hơn trong cách yêu?',
    singleAdvice: 'Bỏ lại phía sau cảm giác tự trách; bạn hoàn toàn xứng đáng với một tình yêu tôn trọng và nâng niu.',
    coupleAdvice: 'Cởi mở tha thứ một hiểu lầm cũ và tái cam kết cùng nhau bước tiếp với sự thấu hiểu sâu hơn.'
  },
  {
    id: '21_World',
    number: 21,
    romanNumeral: 'XXI',
    name: 'Thế Giới',
    englishName: 'The World',
    image: '/picture/tarot/21_World.jpg',
    keywords: 'Trọn vẹn · Viên mãn · Thành tựu',
    loveMeaning: 'Một chu kỳ tình cảm khép lại trong sự viên mãn và trọn vẹn. Tình yêu đạt đến độ chín của sự gắn kết, thấu hiểu và cùng nhau tạo dựng một không gian bình yên.',
    advice: 'Ghi nhận và trân trọng hành trình mà cả hai đã cùng nhau đi qua; bạn đang ở đúng nơi mình thuộc về.',
    question: 'Điều trọn vẹn nhất mà tình yêu này mang lại cho cuộc sống của bạn là gì?',
    singleAdvice: 'Bạn đang ở trạng thái đủ đầy và trọn vẹn từ bên trong; hãy sẵn sàng cho một tình yêu trưởng thành.',
    coupleAdvice: 'Cùng nhau ăn mừng một cột mốc ý nghĩa và tự hào về tình cảm bền chặt hai bạn đã vun đắp.'
  }
];

export function getRandomTarotCards(count: number): TarotCard[] {
  const pool = [...MAJOR_ARCANA];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}
