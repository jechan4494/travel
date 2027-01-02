// Words of open map data in every language we show (columns follow `langs`). Only what the data says is ever worded here.
import { langs, type Lang } from './lang';

const table = (rows: Record<string, string>) => Object.fromEntries(Object.entries(rows).map(([key, line]) => {
  const words = line.split('|');
  return [key, Object.fromEntries(langs.map((l, i) => [l, words[i]!])) as Record<Lang, string>];
})) as Record<string, Record<Lang, string>>;

/** What kind of place: values of tourism, amenity, shop, historic, leisure, railway, aeroway... */
export const kinds = table({
  restaurant: '음식점|restaurant|レストラン|餐厅|餐廳|restaurante|restaurant|Restaurant|ร้านอาหาร|nhà hàng',
  fast_food: '간편식|fast food|ファストフード店|快餐店|速食店|comida rápida|restauration rapide|Schnellrestaurant|ร้านฟาสต์ฟู้ด|quán ăn nhanh',
  food_court: '푸드코트|food court|フードコート|美食广场|美食廣場|patio de comidas|aire de restauration|Food-Court|ศูนย์อาหาร|khu ẩm thực',
  cafe: '카페|café|カフェ|咖啡馆|咖啡廳|cafetería|café|Café|คาเฟ่|quán cà phê',
  bar: '바|bar|バー|酒吧|酒吧|bar|bar|Bar|บาร์|quán bar',
  pub: '펍|pub|パブ|酒馆|酒館|pub|pub|Kneipe|ผับ|quán rượu',
  ice_cream: '아이스크림 가게|ice cream shop|アイスクリーム店|冰淇淋店|冰淇淋店|heladería|glacier|Eisdiele|ร้านไอศกรีม|tiệm kem',
  bakery: '빵집|bakery|ベーカリー|面包店|麵包店|panadería|boulangerie|Bäckerei|ร้านเบเกอรี่|tiệm bánh',
  attraction: '관광 명소|tourist attraction|観光名所|旅游景点|觀光景點|atracción turística|attraction touristique|Sehenswürdigkeit|สถานที่ท่องเที่ยว|điểm tham quan',
  museum: '박물관|museum|博物館|博物馆|博物館|museo|musée|Museum|พิพิธภัณฑ์|bảo tàng',
  gallery: '미술관|art gallery|美術館|美术馆|美術館|galería de arte|galerie d’art|Kunstgalerie|หอศิลป์|phòng trưng bày nghệ thuật',
  viewpoint: '전망 명소|viewpoint|展望スポット|观景点|觀景點|mirador|point de vue|Aussichtspunkt|จุดชมวิว|điểm ngắm cảnh',
  artwork: '예술 작품|artwork|芸術作品|艺术作品|藝術作品|obra de arte|œuvre d’art|Kunstwerk|งานศิลปะ|tác phẩm nghệ thuật',
  theme_park: '테마파크|theme park|テーマパーク|主题公园|主題樂園|parque temático|parc à thème|Freizeitpark|สวนสนุก|công viên giải trí',
  zoo: '동물원|zoo|動物園|动物园|動物園|zoológico|zoo|Zoo|สวนสัตว์|sở thú',
  aquarium: '수족관|aquarium|水族館|水族馆|水族館|acuario|aquarium|Aquarium|พิพิธภัณฑ์สัตว์น้ำ|thủy cung',
  place_of_worship: '종교 시설|place of worship|宗教施設|宗教场所|宗教場所|lugar de culto|lieu de culte|Gotteshaus|ศาสนสถาน|nơi thờ tự',
  shrine: '신사|shrine|神社|神社|神社|santuario|sanctuaire|Schrein|ศาลเจ้า|đền thờ',
  temple: '절|temple|寺院|寺庙|寺廟|templo|temple|Tempel|วัด|chùa',
  castle: '성|castle|城|城堡|城堡|castillo|château|Burg|ปราสาท|lâu đài',
  monument: '기념물|monument|記念碑|纪念碑|紀念碑|monumento|monument|Denkmal|อนุสาวรีย์|đài tưởng niệm',
  memorial: '기념비|memorial|記念碑|纪念碑|紀念碑|monumento conmemorativo|mémorial|Gedenkstätte|อนุสรณ์สถาน|đài kỷ niệm',
  ruins: '유적|ruins|遺跡|遗迹|遺跡|ruinas|ruines|Ruine|ซากโบราณสถาน|di tích',
  park: '공원|park|公園|公园|公園|parque|parc|Park|สวนสาธารณะ|công viên',
  garden: '정원|garden|庭園|花园|花園|jardín|jardin|Garten|สวน|vườn',
  mall: '쇼핑몰|shopping mall|ショッピングモール|购物中心|購物中心|centro comercial|centre commercial|Einkaufszentrum|ห้างสรรพสินค้า|trung tâm mua sắm',
  department_store: '백화점|department store|百貨店|百货商店|百貨公司|grandes almacenes|grand magasin|Kaufhaus|ห้างสรรพสินค้า|cửa hàng bách hóa',
  supermarket: '슈퍼마켓|supermarket|スーパーマーケット|超市|超市|supermercado|supermarché|Supermarkt|ซูเปอร์มาร์เก็ต|siêu thị',
  convenience: '편의점|convenience store|コンビニ|便利店|便利商店|tienda de conveniencia|supérette|Spätkauf|ร้านสะดวกซื้อ|cửa hàng tiện lợi',
  clothes: '옷 가게|clothing store|衣料品店|服装店|服飾店|tienda de ropa|boutique de vêtements|Bekleidungsgeschäft|ร้านเสื้อผ้า|cửa hàng quần áo',
  shoes: '신발 가게|shoe store|靴店|鞋店|鞋店|zapatería|magasin de chaussures|Schuhgeschäft|ร้านรองเท้า|cửa hàng giày',
  gift: '기념품 가게|gift shop|ギフトショップ|礼品店|禮品店|tienda de regalos|boutique de cadeaux|Geschenkladen|ร้านขายของที่ระลึก|cửa hàng quà tặng',
  books: '서점|bookstore|書店|书店|書店|librería|librairie|Buchhandlung|ร้านหนังสือ|hiệu sách',
  cosmetics: '화장품 가게|cosmetics store|化粧品店|化妆品店|化妝品店|tienda de cosméticos|boutique de cosmétiques|Kosmetikgeschäft|ร้านเครื่องสำอาง|cửa hàng mỹ phẩm',
  electronics: '전자제품 매장|electronics store|家電量販店|电子产品商店|電器行|tienda de electrónica|magasin d’électronique|Elektronikgeschäft|ร้านอิเล็กทรอนิกส์|cửa hàng điện tử',
  marketplace: '시장|market|市場|市场|市場|mercado|marché|Markt|ตลาด|chợ',
  hotel: '호텔|hotel|ホテル|酒店|飯店|hotel|hôtel|Hotel|โรงแรม|khách sạn',
  hostel: '호스텔|hostel|ホステル|青年旅舍|青年旅館|albergue|auberge de jeunesse|Hostel|โฮสเทล|nhà nghỉ tập thể',
  guest_house: '게스트하우스|guest house|ゲストハウス|民宿|民宿|casa de huéspedes|maison d’hôtes|Pension|เกสต์เฮาส์|nhà khách',
  apartment: '레지던스|holiday apartment|アパートメントホテル|公寓式住宿|公寓式住宿|apartamento turístico|appartement de vacances|Ferienwohnung|อพาร์ตเมนต์ให้เช่า|căn hộ nghỉ dưỡng',
  theatre: '극장|theatre|劇場|剧院|劇院|teatro|théâtre|Theater|โรงละคร|nhà hát',
  cinema: '영화관|cinema|映画館|电影院|電影院|cine|cinéma|Kino|โรงภาพยนตร์|rạp chiếu phim',
  station: '역|station|駅|车站|車站|estación|gare|Bahnhof|สถานี|nhà ga',
  tram_stop: '트램 정류장|tram stop|路面電車停留場|电车站|電車站|parada de tranvía|arrêt de tramway|Straßenbahnhaltestelle|ป้ายรถราง|trạm xe điện',
  bus_station: '버스 터미널|bus station|バスターミナル|汽车站|巴士總站|estación de autobuses|gare routière|Busbahnhof|สถานีขนส่ง|bến xe buýt',
  bus_stop: '버스 정류장|bus stop|バス停|公交车站|公車站|parada de autobús|arrêt de bus|Bushaltestelle|ป้ายรถเมล์|trạm xe buýt',
  ferry_terminal: '페리 터미널|ferry terminal|フェリーターミナル|渡轮码头|渡輪碼頭|terminal de ferris|gare maritime|Fähranleger|ท่าเรือเฟอร์รี่|bến phà',
  aerodrome: '공항|airport|空港|机场|機場|aeropuerto|aéroport|Flughafen|สนามบิน|sân bay',
});
/** Our own categories, when the map says nothing finer. */
export const categoryWords = table({
  food: '음식점|restaurant|飲食店|餐饮店|餐飲店|restaurante|restaurant|Restaurant|ร้านอาหาร|nhà hàng',
  cafe: '카페|café|カフェ|咖啡馆|咖啡廳|cafetería|café|Café|คาเฟ่|quán cà phê',
  sight: '관광지|sight|観光スポット|景点|景點|lugar de interés|site touristique|Sehenswürdigkeit|สถานที่ท่องเที่ยว|điểm tham quan',
  shop: '상점|shop|お店|商店|商店|tienda|magasin|Geschäft|ร้านค้า|cửa hàng',
  stay: '숙소|accommodation|宿泊施設|住宿|住宿|alojamiento|hébergement|Unterkunft|ที่พัก|chỗ ở',
  transport: '교통시설|transport stop|交通施設|交通设施|交通設施|transporte|transport|Verkehrshalt|จุดขนส่ง|điểm giao thông',
  other: '장소|place|場所|地点|地點|lugar|lieu|Ort|สถานที่|địa điểm',
});
export const cuisines = table({
  ramen: '라멘|ramen|ラーメン|拉面|拉麵|ramen|ramen|Ramen|ราเมน|ramen',
  sushi: '스시|sushi|寿司|寿司|壽司|sushi|sushi|Sushi|ซูชิ|sushi',
  japanese: '일식|Japanese|日本料理|日本料理|日本料理|japonesa|japonaise|japanisch|อาหารญี่ปุ่น|món Nhật',
  takoyaki: '타코야키|takoyaki|たこ焼き|章鱼烧|章魚燒|takoyaki|takoyaki|Takoyaki|ทาโกะยากิ|takoyaki',
  okonomiyaki: '오코노미야키|okonomiyaki|お好み焼き|大阪烧|大阪燒|okonomiyaki|okonomiyaki|Okonomiyaki|โอโคโนมิยากิ|okonomiyaki',
  udon: '우동|udon|うどん|乌冬面|烏龍麵|udon|udon|Udon|อุด้ง|udon',
  soba: '소바|soba|そば|荞麦面|蕎麥麵|soba|soba|Soba|โซบะ|soba',
  yakiniku: '야키니쿠|yakiniku|焼肉|日式烤肉|日式燒肉|yakiniku|yakiniku|Yakiniku|ยากินิกุ|yakiniku',
  yakitori: '야키토리|yakitori|焼き鳥|烤鸡串|烤雞串|yakitori|yakitori|Yakitori|ยากิโทริ|yakitori',
  tempura: '덴푸라|tempura|天ぷら|天妇罗|天婦羅|tempura|tempura|Tempura|เทมปุระ|tempura',
  curry: '카레|curry|カレー|咖喱|咖哩|curry|curry|Curry|แกงกะหรี่|cà ri',
  burger: '버거|burgers|ハンバーガー|汉堡|漢堡|hamburguesas|burgers|Burger|เบอร์เกอร์|burger',
  pizza: '피자|pizza|ピザ|披萨|披薩|pizza|pizza|Pizza|พิซซ่า|pizza',
  italian: '이탈리안|Italian|イタリア料理|意大利菜|義大利菜|italiana|italienne|italienisch|อาหารอิตาเลียน|món Ý',
  chinese: '중식|Chinese|中華料理|中餐|中菜|china|chinoise|chinesisch|อาหารจีน|món Hoa',
  korean: '한식|Korean|韓国料理|韩国菜|韓國菜|coreana|coréenne|koreanisch|อาหารเกาหลี|món Hàn',
  coffee_shop: '커피|coffee|コーヒー|咖啡|咖啡|café|café|Kaffee|กาแฟ|cà phê',
  cake: '케이크|cake|ケーキ|蛋糕|蛋糕|pasteles|gâteaux|Kuchen|เค้ก|bánh ngọt',
  ice_cream: '아이스크림|ice cream|アイスクリーム|冰淇淋|冰淇淋|helado|glaces|Eis|ไอศกรีม|kem',
  donut: '도넛|donuts|ドーナツ|甜甜圈|甜甜圈|donuts|donuts|Donuts|โดนัท|bánh donut',
  sandwich: '샌드위치|sandwiches|サンドイッチ|三明治|三明治|sándwiches|sandwichs|Sandwiches|แซนด์วิช|bánh mì kẹp',
  seafood: '해산물|seafood|海鮮|海鲜|海鮮|marisco|fruits de mer|Meeresfrüchte|อาหารทะเล|hải sản',
  steak_house: '스테이크|steak|ステーキ|牛排|牛排|carne a la parrilla|steaks|Steak|สเต๊ก|bít tết',
  kushikatsu: '쿠시카츠|kushikatsu|串カツ|炸串|炸串|kushikatsu|kushikatsu|Kushikatsu|คุชิคัตสึ|kushikatsu',
  bakery: '베이커리|baked goods|ベーカリー|烘焙|烘焙|panadería|boulangerie|Backwaren|เบเกอรี่|bánh nướng',
  french: '프렌치|French|フランス料理|法国菜|法國菜|francesa|française|französisch|อาหารฝรั่งเศส|món Pháp',
  thai: '태국|Thai|タイ料理|泰国菜|泰國菜|tailandesa|thaïlandaise|thailändisch|อาหารไทย|món Thái',
  indian: '인도|Indian|インド料理|印度菜|印度菜|india|indienne|indisch|อาหารอินเดีย|món Ấn Độ',
  vietnamese: '베트남|Vietnamese|ベトナム料理|越南菜|越南菜|vietnamita|vietnamienne|vietnamesisch|อาหารเวียดนาม|món Việt',
  tonkatsu: '돈카츠|tonkatsu|とんかつ|炸猪排|炸豬排|tonkatsu|tonkatsu|Tonkatsu|ทงคัตสึ|tonkatsu',
  gyudon: '규동|gyudon|牛丼|牛肉盖饭|牛丼|gyudon|gyudon|Gyudon|กิวด้ง|gyudon',
  noodle: '면 요리|noodles|麺類|面食|麵食|fideos|nouilles|Nudelgerichte|ก๋วยเตี๋ยว|món mì',
  barbecue: '바비큐|barbecue|バーベキュー|烧烤|燒烤|barbacoa|barbecue|Barbecue|บาร์บีคิว|đồ nướng',
  chicken: '치킨|chicken|チキン|鸡肉料理|雞肉料理|pollo|poulet|Hähnchen|ไก่|gà',
  regional: '향토 음식|regional food|郷土料理|地方菜|地方料理|cocina regional|cuisine régionale|regionale Küche|อาหารท้องถิ่น|món địa phương',
  asian: '아시아 음식|Asian|アジア料理|亚洲菜|亞洲料理|asiática|asiatique|asiatisch|อาหารเอเชีย|món Á',
  dessert: '디저트|desserts|デザート|甜点|甜點|postres|desserts|Desserts|ของหวาน|món tráng miệng',
  tea: '차|tea|お茶|茶|茶|té|thé|Tee|ชา|trà',
});
/** Facilities and services, shown only when the map states them. */
export const facts = table({
  wifi: '와이파이|Wi-Fi|Wi-Fi|有 Wi-Fi|有 Wi-Fi|Wi-Fi|Wi-Fi|WLAN|Wi-Fi|Wi-Fi',
  wheelchair: '휠체어 이용 가능|wheelchair accessible|車椅子対応|轮椅可通行|輪椅可通行|accesible en silla de ruedas|accessible en fauteuil roulant|rollstuhlgerecht|รองรับรถเข็น|lối đi cho xe lăn',
  outdoor: '야외 좌석|outdoor seating|屋外席あり|有户外座位|有戶外座位|terraza|terrasse|Außenplätze|ที่นั่งกลางแจ้ง|chỗ ngồi ngoài trời',
  takeaway: '포장 가능|takeaway|持ち帰り可|可外带|可外帶|para llevar|à emporter|zum Mitnehmen|ซื้อกลับบ้านได้|bán mang đi',
  reservation: '예약 가능|takes reservations|予約可|可预订|可訂位|admite reservas|réservation possible|Reservierung möglich|จองได้|nhận đặt chỗ',
  reservation_required: '예약 필수|reservation required|要予約|须预订|須訂位|reserva obligatoria|réservation obligatoire|Reservierung nötig|ต้องจองล่วงหน้า|phải đặt trước',
  vegetarian: '채식 메뉴 있음|vegetarian options|ベジタリアン対応|有素食|有素食|opciones vegetarianas|options végétariennes|vegetarische Gerichte|มีเมนูมังสวิรัติ|có món chay',
  halal: '할랄|halal|ハラール|清真|清真|halal|halal|halal|ฮาลาล|halal',
  cards: '카드 결제 가능|cards accepted|カード可|可刷卡|可刷卡|acepta tarjetas|cartes acceptées|Kartenzahlung|รับบัตร|nhận thẻ',
  smoke_free: '금연|no smoking|禁煙|禁烟|禁菸|no fumar|non-fumeur|rauchfrei|ห้ามสูบบุหรี่|cấm hút thuốc',
  fee: '입장료 있음|entry fee|入場料あり|需购票|需購票|entrada de pago|entrée payante|Eintritt kostenpflichtig|มีค่าเข้าชม|có thu phí vào cửa',
  free: '무료 입장|free entry|入場無料|免费入场|免費入場|entrada gratuita|entrée gratuite|Eintritt frei|เข้าชมฟรี|vào cửa miễn phí',
});
export const hourWords = table({
  always: '24시간|open 24 hours|24時間営業|24小时营业|24小時營業|abierto 24 horas|ouvert 24 h/24|rund um die Uhr geöffnet|เปิด 24 ชั่วโมง|mở cửa 24 giờ',
  off: '휴무|closed|休業|休息|公休|cerrado|fermé|geschlossen|ปิด|nghỉ',
  holiday: '공휴일|public holidays|祝日|节假日|國定假日|festivos|jours fériés|Feiertage|วันหยุดนักขัตฤกษ์|ngày lễ',
  open: '지금 영업 중|open now|営業中|营业中|營業中|abierto ahora|ouvert|jetzt geöffnet|เปิดอยู่|đang mở cửa',
  closed: '지금은 영업 종료|closed now|営業時間外|已打烊|已打烊|cerrado ahora|fermé actuellement|derzeit geschlossen|ปิดอยู่|đang đóng cửa',
});
const ending = (word: string) => { const c = word.charCodeAt(word.length - 1); return c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? '이에요' : '예요'; };
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const plain = (join: string) => (kind: string, city: string | null) => city ? `${cap(kind)} ${join} ${city}.` : `${cap(kind)}.`;
/** "Restaurant in Osaka." */
export const placeLine: Record<Lang, (kind: string, city: string | null) => string> = {
  ko: (kind, city) => `${city ? city + '에 있는 ' : ''}${kind}${ending(kind)}.`,
  ja: (kind, city) => `${city ? city + 'にある' : ''}${kind}です。`,
  'zh-Hans': (kind, city) => `${city ? '位于' + city + '的' : ''}${kind}。`, 'zh-Hant': (kind, city) => `${city ? '位於' + city + '的' : ''}${kind}。`,
  en: plain('in'), es: plain('en'), fr: plain('à'), de: plain('in'), vi: plain('ở'),
  th: (kind, city) => city ? `${kind}ใน${city}` : kind,
};
const lines = table({
  serves: '확인된 음식 종류: {}.|Food served: {}.|料理の種類: {}。|菜系：{}。|料理種類：{}。|Tipo de comida: {}.|Cuisine : {}.|Küche: {}.|ประเภทอาหาร: {}|Loại món: {}.',
  brand: '브랜드: {}.|Brand: {}.|ブランド: {}。|品牌：{}。|品牌：{}。|Marca: {}.|Marque : {}.|Marke: {}.|แบรนด์: {}|Thương hiệu: {}.',
  operator: '운영: {}.|Operated by {}.|運営: {}。|运营方：{}。|營運單位：{}。|Operado por {}.|Exploité par {}.|Betreiber: {}.|ดำเนินการโดย {}|Đơn vị vận hành: {}.',
  since: '{}년부터 있던 곳이에요.|Dates from {}.|{}年から。|始于{}年。|始於{}年。|Data de {}.|Date de {}.|Aus dem Jahr {}.|มีมาตั้งแต่ปี {}|Có từ năm {}.',
  menu: '상세 메뉴 정보는 아직 확인되지 않았어요.|Menu details are not confirmed yet.|詳しいメニューはまだ確認できていません。|详细菜单尚未确认。|詳細菜單尚未確認。|Aún no hay datos confirmados del menú.|Le détail du menu n’est pas encore confirmé.|Genaue Angaben zur Karte liegen noch nicht vor.|ยังไม่มีข้อมูลเมนูที่ยืนยันแล้ว|Chưa có thông tin thực đơn được xác nhận.',
  more: '자세한 소개 정보는 아직 확인되지 않았어요.|No further details are confirmed yet.|詳しい情報はまだ確認できていません。|更多详情尚未确认。|更多詳情尚未確認。|Aún no hay más datos confirmados.|Aucun autre détail confirmé pour l’instant.|Weitere Angaben liegen noch nicht vor.|ยังไม่มีรายละเอียดเพิ่มเติมที่ยืนยันแล้ว|Chưa có thêm thông tin được xác nhận.',
});
export const line = (key: keyof typeof lines, lang: Lang, value = '') => lines[key]![lang].replace('{}', value);
