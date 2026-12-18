export interface EncounterDef {
  t: string;
  d: string;
  a: string;
  b: string;
  c?: string;
  season?: number;
  region?: "pass" | "desert" | "blacksea" | "med" | "east";
  chainKey?: string;
}

export interface EncounterChainFollowup {
  t: string;
  d: string;
  a: string;
  b: string;
}

export const ENC_LAND: EncounterDef[]=[
  {t:"Gezgin Tüccar Kafilesi",d:"Yolda tecrübeli bir tüccar kafilesiyle karşılaştın. Pazar haberleri ve ucuz yük teklif ediyor.",a:"Haberleri dinle (+3 şehir fiyatı)",b:"Ucuz yük al (120 🪙 → 2 mal)"},
  {t:"Sarp Dağ Geçidi",d:"Kılavuz, ana kervan yolu yerine sarp ama kısa bir dağ geçidi öneriyor.",a:"Geçidi dene (%55+ hızlan / %45 gecik)",b:"Ana yoldan güvenle devam et (+moral)"},
  {t:"Harami Pususu İzi",d:"İlerideki derbentte haramilerin yol kestiği duyuldu. Nasıl davranacaksın?",a:"Muhafızlarla yar (+12 itibar veya %15 yük)",b:"Geçiş akçesi öde (90 🪙, hasarsız)",c:"Ferman / İtibar göster (35+ itibar ücretsiz)"},
  {t:"Yolda Kalmış Ahi Kafilesi",d:"Arabası kırılmış bir Ahi ustası ve çırakları yardım bekliyor.",a:"Yardım et (75 🪙 → +15 itibar, +10 moral)",b:"Vakit kaybetmeden yoluna devam et"},
  {t:"Selçuklu Subaşı Devriyesi",d:"Sancak taşıyan subaşı devriyesi yol güvenliğini denetliyor ve yük manifestonu soruyor.",a:"Vergi mührü / Ferman sun (+8 itibar, güvenli)",b:"Küçük bir ikram ver (60 🪙 → +10 itibar)",c:"Yol hakkında istihbarat sor (+3 şehir)"},
  {t:"Kervansaray Misafirperverliği",d:"Yol üzerindeki eski bir ribatta dervişler sıcak çorba ve yem ikram ediyor.",a:"Dinlen ve erzak tazele (+moral, sonraki +%15 hız)",b:"Pazar dedikodularını dinle (+3 şehir)",c:"Bağış yap (50 🪙 → +12 itibar, +12 moral)"},
  {t:"Sınır Gümrük Kapısı",d:"İki devlet arasındaki geçitte gümrükçüler ek bac talep ediyor.",a:"Resmî bac öde (85 🪙, sorunsuz)",b:"Pazarlık et (İtibar testi: 0 ya da 105 🪙)",c:"Yan patikadan dolaş (+%25 süre, ücretsiz)"},
  {t:"Şifacı Lokman Hekim",d:"Seyyar bir hekim kafilesi hayvanlar için şifalı ot ve kervan iksiri satıyor.",a:"İksir al (80 🪙 → +%35 hız, -yorgunluk)",b:"Teşekkür edip geç"},
  {t:"Nadir Baharat Seyyarı",d:"Doğu'dan dönen gizemli bir seyyar tüccar sandığındaki son safran ve baharatı ucuza bırakıyor.",a:"Sandığı satın al (140 🪙 → 2 nadir baharat)",b:"Yol takası yap (+4 itibar, +moral)"},
  {t:"Kilikya / Zagros Kış Tipisi",d:"Dağ geçidinde şiddetli tipi yolu örttü; develer rüzgâra karşı zorlanıyor.",a:"Tipiyi yar (%50 hızlı geçiş / %50 yorgunluk + gecikme)",b:"En yakın kervansaraya sığın (+%20 süre, +10 moral)",season:3,region:"pass"},
  {t:"Çöl Sıcağı ve Serap",d:"Kavurucu yaz güneşinde ufukta bir vaha belirdi; kılavuz bunun serap olabileceğini söylüyor.",a:"Vahaya yönel (%45 taze su & hız / %55 susuzluk + gecikme)",b:"Mataraları bölüşüp ana rotada kal (+yorgunluk, güvenli)",season:1,region:"desert"},
  {t:"Gizli Geçit Kılavuzu",d:"Yaşlı bir derbent kılavuzu, vergisiz bir kestirme patika bildiğini fısıldıyor.",a:"Kılavuzla anlaş (devam → seçim)",b:"Ana yoldan şaşma (+4 moral)",region:"pass",chainKey:"secret_pass"},
  {t:"Terkedilmiş Ganimet Sandığı",d:"Yol kenarındaki yıkık kulede mühürlü bir tüccar sandığı buldun.",a:"Sandığı aç ve incele (devam → seçim)",b:"Mühre dokunma, subaşına bildir (+8 itibar, +50 🪙)",chainKey:"sealed_chest"}
];
export const ENC_SEA: EncounterDef[]=[
  {t:"Uygun Rüzgâr",d:"Kaptan, arkadan esen güçlü poyrazla açık denize açılarak limana erken varmayı öneriyor.",a:"Yelken aç (%65+ hızlan / %35 dalga)",b:"Kıyıyı güvenle takip et (+moral)"},
  {t:"Akdeniz Korsanları",d:"Ufukta korsan kadırgasının yelkeni göründü! Nasıl karşılık vereceksin?",a:"Muhafızlarla savun (+14 itibar veya %15 yük)",b:"Haraç öde (110 🪙, güvenli geçiş)",c:"Sancak ve Ferman ile blöf yap (40+ itibar)"},
  {t:"Venedik Tüccar Gemisi",d:"Yanınızdan geçen Venedik kadırgası liman haberleri ve kelepir yük takası öneriyor.",a:"Liman haberleri al (tüm liman fiyatları)",b:"Kelepir yük al (130 🪙 → 2 lüks mal)"},
  {t:"Sığ Resif ve Deniz Feneri",d:"Gece sisinde kıyı feneri söndü; kayalıklara yakın seyrediyorsunuz.",a:"Kılavuz fenerciye ücret ver (65 🪙, +6 XP)",b:"İskandil atıp yavaş ilerle (+%25 süre)"},
  {t:"Ceneviz Kalyonuyla Karşılaşma",d:"Ağır yüklü bir Ceneviz kalyonu baharat ve ipek takası teklif ediyor.",a:"Nadir mal al (145 🪙 → 2 ipek/baharat)",b:"Güvenli liman haritası sor (+4 liman, +moral)"},
  {t:"Ani Bora ve Dalga",d:"Ufukta kara bulutlar toplandı, rüzgâr şiddetleniyor.",a:"Yelkeni zorla (%62 hızlan / %38 gecik)",b:"Koyda fırtınanın dinmesini bekle (+%20 süre, +moral)"},
  {t:"Karadeniz Sağanağı",d:"Sert kuzey sağanağı güverteyi sular altında bıraktı; görüş hızla düşüyor.",a:"Fırtınayı yarmaya çalış (%55 erken varış / %45 hasar + gecikme)",b:"Rüzgârı yana alıp sakin koya çekil (+%22 süre, +6 moral)",region:"blacksea"},
  {t:"Akdeniz Meltemi ve Korsan İzi",d:"Sert meltemle açılan sularda eski bir korsan devriyesinin izi görüldü.",a:"Açık denizden hızlı kaç (%60 güvenli & hızlı / %40 çatışma)",b:"Kıyı gözetleme kulesine sığın (+%15 süre, güvenli)",region:"med"},
  {t:"Batık Kadırga Kalıntısı",d:"Sığ koyda eski bir ticaret kadırgasının direği su üstünde parlıyor.",a:"Dalgıç gönder ve ambarı yokla (devam → seçim)",b:"Konumu liman reisine bildir (+6 itibar, +65 🪙)",chainKey:"sunken_galley"}
];

export const ENC_CHAIN: Record<string, EncounterChainFollowup> = {
  secret_pass: {
    t:"Gizli Geçit Çıkışı",
    d:"Patika daraldı; kılavuz ek ücret karşılığında gümrükçülerin devriyesinden kaçırmayı teklif ediyor.",
    a:"Bahşiş ver (60 🪙 → kalan süre %35 kısalır, +XP)",
    b:"Normal yola bağlan (+6 moral, sorunsuz)"
  },
  sealed_chest: {
    t:"Mühürlü Sandığın Sırrı",
    d:"Sandığın içinde kıymetli safran ve başka bir hanedanın mühürlü borç senetleri var.",
    a:"Malları kervana al (+180 🪙 değer, -6 itibar riski)",
    b:"Senetleri devlete teslim et (+16 itibar, +100 🪙 ödül, +ilişki)"
  },
  sunken_galley: {
    t:"Batık Ambarında Keşif",
    d:"Dalgıç, batık ambarından ıslanmamış ipek sandığı çıkardı ancak dalgalar kabarıyor.",
    a:"Hemen çekip çıkar (+2 nadir yük veya yorgunluk)",
    b:"Halatı kes, güvenli dön (+8 moral, +40 🪙 buluntu)"
  }
};

export function pickContextualEncounter(params: {
  hasSea: boolean;
  seasonIdx: number;
  hasPass?: boolean;
  isDesert?: boolean;
  isBlackSea?: boolean;
  rng?: () => number;
}): number {
  const { hasSea, seasonIdx, hasPass = false, isDesert = false, isBlackSea = false, rng = Math.random } = params;
  const list = hasSea ? ENC_SEA : ENC_LAND;
  const weights = list.map((ev) => {
    let w = 1;
    if (ev.season !== undefined) {
      w = ev.season === seasonIdx ? 2.6 : 0.15;
    }
    if (ev.region === "pass" && hasPass) w *= 2.0;
    if (ev.region === "desert" && isDesert) w *= 2.2;
    if (ev.region === "blacksea" && isBlackSea) w *= 2.4;
    if (ev.chainKey) w *= 1.15;
    return Math.max(0.05, w);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < weights.length; i++) {
    r -= weights[i];
    if (r <= 0) return i;
  }
  return Math.max(0, list.length - 1);
}

export const ENG=[
 "Anadolu halıları Konya ve Aksaray çevresinde dokunurdu; sağlam ve renkli desenleri uzak ülkelere kadar ihraç edilirdi.",
 "Çin'den İpek Yolu'yla gelen ipek, Bizans ve Anadolu pazarlarında altın değerindeydi; kervansaraylar bu ticareti korurdu.",
 "Biber, tarçın ve karanfil Hint Okyanusu'ndan Mısır ve Suriye limanlarına, oradan da Venedik gemilerine ve Anadolu kervanlarına taşınırdı.",
 "Karadeniz ormanlarının kerestesi gemi ve yapı için aranırdı; Sinop ve Trabzon çevresi önemli bir kaynaktı.",
 "Tuz Gölü çevresindeki tuzlalar devlet hazinesine gelir sağlardı; eti saklamanın başlıca yolu tuzdu.",
 "Anadolu'nun batı ve orta ovalarındaki buğday şehirleri besler; kuraklık veya kuşatma yıllarında lonca sipariş ödülleri hızla yükselirdi.",
 "Şeker pahalı olduğu için bal başlıca tatlandırıcıydı; yaz sıcaklarında uzun kervan yollarında bozulmaması için tuz ve serin ambarlarda saklanırdı.",
 "Tabakhanelerde işlenen deri; ayakkabı, eyer ve kitap cildi için değerli bir zanaat malıydı.",
 "Bakır kap kacak ve para basımı için gerekliydi; Ergani çevresindeki madenler Anadolu'nun önemli kaynağıydı.",
 "Üzüm hem sofralık hem şarap ve pekmez için yetiştirilirdi; Anadolu ve Kıbrıs bağları ünlüydü.",
 "Selçuklu çinisi, Konya'daki saray ve medreselerde kullanılan firuze ve lacivert sırlı kaplamalarıyla tanınır.",
 "En pahalı baharatlardan biridir; bir gram için yüzlerce çiçek gerekir. Boya ve ilaç olarak da kullanılırdı.",
 "Afganistan madenlerinden gelen lacivert taş, ressamların en değerli mavi boyasının hammaddesiydi.",
 "Gül yapraklarından damıtılan gülsuyu tatlılarda, ilaçlarda ve ikram geleneğinde kullanılırdı.",
 "Ege, Akdeniz ve Suriye zeytinyağı; yemek, aydınlatma ve sabun için temel maldı.",
 "Şap, kumaş boyamada rengi sabitleyen bir maddedir; Afyon'un eski adı Karahisar-ı Şap'tır ve bölge bu madeniyle ünlüydü.",
 "Ankara keçisinin tiftiğinden dokunan sof, hafif ve parlak bir kumaştı; Ankara'nın ihraç malıydı.",
 "Kurutulmuş incir uzun yolculuklar için dayanıklı bir yiyecekti; Ege'den limanlara taşınırdı.",
 "Baltık kıyısından gelen kehribar, takı ve nazarlık olarak çok değerliydi; kervan yollarıyla Doğu'ya ulaşırdı.",
 "Akdeniz kıyılarında yetişen keçiboynuzu, tatlandırıcı ve hayvan yemi olarak kullanılırdı.",
 "Kıbrıs'ın tatlı şarabı (Commandaria), Orta Çağ'da Avrupa saraylarında aranan bir lezzetti.",
 "Şeker kamışı Suriye ve Kıbrıs'ta yetiştirilip işlenirdi; Haçlılar sayesinde Avrupa'da lüks bir mal oldu.",
 "Külçe altın hem Selçuklu dinarı hem de Venedik dukası darphanelerinin temel emtiasıydı; Kahire ve Bağdat sarraflarında yüksek hacimle el değiştirirdi.",
 "Anadolu'nun Gümüşhane, Larende ve Bayburt madenlerinden çıkarılan gümüş, dirhem basımında ve Doğu-Batı kervan ticaretinde başlıca ödeme aracıydı.",
 "Toroslar ve Anadolu demir ocaklarından çıkarılan cevher, Kayseri ve Şam'daki demircilerde kılıç çeliği ve tarım aletine dönüşürdü.",
 "Bakırla karıştırılıp tunç ve bronz yapımında kullanılan kalay, Akdeniz ve Basra limanlarından kervanlarla Anadolu içlerine taşınırdı.",
 "Konya ve Ladik çevresinden çıkarılan cıva, altın arıtma, ayna sırlama ve tıpta aranan nadir bir simya madeniydi.",
 "Basra Körfezi ve Hürmüz dalgıçlarının çıkardığı doğal inciler, saray takıları ve hilat süslemeleri için servet değerindeydi.",
 "Marmara Adası ve Afyon ocaklarından kesilen beyaz mermer, Selçuklu medreseleri, kervansaray portalleri ve cami sütunlarında kullanılırdı.",
 "Orta Asya ve Tibet'ten İpek Yolu'yla Tebriz ve Bağdat'a ulaşan misk, dönemin en kalıcı ve değerli koku ham maddesiydi.",
 "İpek Yolu'ndan İran ve Anadolu'ya gelen ince sırlı porselen kaplar, saray sofralarının ve emir konaklarının en gözde lüks eşyasıydı.",
 "Nil Deltası ve Batı Anadolu'da dokunan hafif keten kumaşlar, sıcak iklimlerde hem günlük giyim hem gemi yelkeni için aranırdı.",
 "Güney Arabistan ve Şam üzerinden gelen günlük ve buhur, mabetlerde, şifahanelerde ve saray törenlerinde yakılırdı.",
 "Karadeniz ve Kafkasya ormanlarından Sinop ve Trabzon iskelelerine indirilen samur ve tilki kürkleri, kış aylarında yüksek kâr getirirdi.",
 "Halep ve Antakya'da defne ve zeytinyağından kaynatılan sert kalıp sabunlar, Doğu Akdeniz'in en ünlü ihraç ürünlerinden biriydi.",
 "Şam ve Konstantinopolis atölyelerinde üflenen renkli cam kandil ve şişeler, kervanlarla dört bir yana taşınırdı.",
 "Karadeniz kıyılarında yetişen fındık, uzun yolculuklara dayanıklı bir azık ve kıymetli bir ihraç ürünüydü.",
 "Anadolu ve bozkır pazarlarında alınıp satılan sığırlar hem tarım gücü hem de et ve deri kaynağıydı.",
 "Sulu nehir boyları ve delta ovalarında beslenen manda, ağır yük çekiminde ve süt ürünlerinde değerliydi.",
 "Anadolu yaylalarının başlıca sürüsü olan koyun; yün, et ve peynir üretiminin temel direğiydi.",
 "Özellikle Ankara ve Toros dağlık bölgelerinde yetiştirilen keçi, tiftik ve deri ticaretinin vazgeçilmeziydi.",
 "Nil Deltası, Mezopotamya ve Gilan ovalarında yetiştirilen pirinç, saray mutfaklarının ve uzun kervanların temel erzağıydı.",
 "Basra, Hicaz ve Mısır vahalarından yüklenen hurma, bozulmadan aylarca dayanmasıyla çöl kervanlarının vazgeçilmez azığıydı.",
 "Anadolu yaylaları, Balkanlar ve bozkırlarda üretilen tulum ve salamura peynirler, kalelerin ve yolculukların başlıca protein kaynağıydı.",
 "Çukurova, Suriye ve Gucerat'ta ekilen pamuk, dokuma tezgâhlarının ham maddesi olarak Akdeniz'den İpek Yolu'na taşınırdı.",
 "Anadolu ve Hindistan'dan çıkarılan kökboya ve çivit, halı, ipek ve sof kumaşlarına canlı rengini veren en aranan lonca maddesiydi.",
 "Semerkant, Bağdat ve Şam imalathanelerinde üretilen keten ve paçavra kâğıdı, medreselerin ve devlet divanlarının temel ihtiyacıydı.",
 "Şam ve Hint ocaklarında dövülen menevişli pota çeliği, hem kılıç ustalığında hem de zırh yapımında eşsiz bir lüks ticaret malıydı.",
 "Türkmen yaylaları, Kıpçak bozkırı ve Necd çöllerinde yetiştirilen binek ve savaş atları, dönemin en yüksek değerli canlı malıydı.",
 "Anadolu ve Mezopotamya'da hem hayvan yemi hem de bira ve ekmek yapımı için en çok ekilen tahıldı.",
 "Kurağa dayanıklı darı, özellikle kırsal bölgelerde ve kıtlık yıllarında halkın temel ekmeğini oluştururdu.",
 "Uzun süre saklanabilen nohut, kervan hanlarında ve kışlık ambarlarda en çok aranan bakliyattı.",
 "Besleyici ve ucuz olan mercimek, Anadolu'dan Mısır'a kadar tüm kervansaray mutfaklarının baş tacıydı.",
 "Akdeniz ve Ege kıyılarından toplanan salamura zeytin, hem kahvaltılık hem de yağ ham maddesiydi.",
 "Karadeniz ve İç Anadolu vadilerinden gelen ceviz, besin değeri yüksek bir kervan azığıydı.",
 "Akdeniz ve İran bahçelerinin kıymetli yemişi badem, saray tatlılarında ve ilaç yapımında kullanılırdı.",
 "Üzüm ve duttan kaynatılan pekmez, şekere göre daha ucuz bir enerji kaynağı olarak kışın çok satılırdı.",
 "Yayla hayvancılığının temel ürünü tereyağı, tulumlarda saklanıp büyük şehirlere taşınırdı.",
 "Çöl ve İpek Yolu'nun yük gemisi olan deve, kervan kapasitesini artıran en stratejik canlı hayvandı.",
 "Bozkır ve Anadolu sürülerinden kırkılan yün, halı ve kışlık kumaş dokumacılığının ham maddesiydi.",
 "Tabakhanelerde işlenip boyanan sahtiyan ve kösele deriler, çizme ve zırh yapımında yüksek değer görürdü.",
 "Kiliseler, camiler ve saraylar için dumansız mum yapımında kullanılan balmumu değerli bir ticaret malıydı.",
 "Yemek, kandil ve sabun üretiminde kullanılan don yağı, kalabalık şehirlerde sürekli talep görürdü.",
 "Kışlık giysi ve kaftan yapımında kullanılan dayanıklı yünlü kumaşlar kuzey pazarlarında çok aranırdı.",
 "Çukurova ve Suriye tezgâhlarında dokunan hafif pamuklu kumaşlar sıcak iklimlerde hızla satılırdı.",
 "Göçebe çadırları, çizmeler ve kervan örtüleri için sıkıştırılmış yünden yapılan keçe vazgeçilmezdi.",
 "Anadolu Türkmen köylerinde dokunan nakışlı kilimler, hafifliği ve dayanıklılığıyla her pazarda alıcı bulurdu.",
 "Kökboya ve çivit ile renklendirilen lüks kumaşlar, soyluların ve saray mensuplarının gözdesiydi.",
 "Eğrilmiş yün, pamuk ve keten iplikleri, dokuma atölyesi bulunan şehirlerde ham madde olarak satılırdı.",
 "Çatı kaplaması, boru yapımı ve gümüş arıtımında kullanılan ağır kurşun, maden şehirlerinden çıkarılırdı.",
 "Sivas ve Konya demircilerinin dövdüğü balta, saban ve çekiçler tarım ve inşaat için her yerde aranırdı.",
 "Erzincan ve Diyarbakır ustalarının kalayladığı bakır kazan ve siniler, çeyiz ve mutfak ticaretinin gözdesiydi.",
 "Hindistan'ın Malabar kıyılarından Kızıldeniz üzerinden gelen karabiber, altın değerinde en popüler baharattı.",
 "Seylan ve Hint yolundan gelen kokulu tarçın kabukları, saray mutfaklarında ve şerbetlerde kullanılırdı.",
 "Doğu adalarından gelen karanfil, hem baharat hem de diş ve ilaç karışımlarında kullanılan çok nadir bir üründü.",
 "Kurutulmuş zencefil kökü, kış aylarında ısıtıcı özelliğiyle hekimlerin ve tüccarların aradığı bir baharattı.",
 "Suriye ve Anadolu mutfağının vazgeçilmezi kimyon, etleri korumak ve tatlandırmak için bolca tüketilirdi.",
 "Güney Anadolu ve Suriye tepelerinden toplanan ekşi sumak, yemeklere lezzet veren bölgesel bir baharattı.",
 "Mezopotamya ve Akdeniz'de yetiştirilen kişniş tohumu, baharat karışımlarının ve turşuların temel öğesiydi.",
 "Doğu Afrika ve Nubya'dan Kızıldeniz yoluyla gelen fildişi, oyma ustalarının ve sarayların lüks malzemesiydi.",
 "Yakut, zümrüt ve firuze gibi kıymetli taşlar, az yer kaplayıp çok yüksek kâr getiren nadir hazinelerdi.",
 "Çin ve İran'dan kervanlarla gelen işlemeli ithal ipekler, Venedik ve Bizans saraylarında rekor fiyata satılırdı.",
 "Çam ormanlarından elde edilen katran, gemi kalafatlamada ve ahşap korumada liman şehirlerinin baş ihtiyacıydı.",
 "Ağaç reçinesi; tütsü, vernik ve gemi bakımında kullanılan hafif ama kıymetli bir orman ürünüydü.",
 "Su küpleri ve erzak kapları için üretilen pişmiş çömlekler, günlük yaşamın en yaygın zanaat malıydı.",
 "İs, mazı ve zamktan yapılan kalıcı kâtip mürekkebi, medrese ve divan merkezlerinde yüksek kâr bırakırdı.",
 "Adaçayı, kekik ve doğadan toplanan şifalı otlar, darüşşifaların ve aktarların temel ilacıydı.",
 "İznik, Trabzon ve Ege bağlarından çıkan yıllanmış şaraplar, Bizans ve Latin limanlarında yüksek rağbet görür; Müslüman ülkelerde satılmaz.",
 "Deşt-i Kıpçak bozkırlarında kısrak sütünden mayalanan kımız, bozkır beylerinin ve kuzey kervanlarının geleneksel içkisidir.",
 "Macaristan, Balkanlar ve Kafkas hanlarında arpadan mayalanan bira, kuzey yollarının en yaygın içeceğidir.",
 "Bal ve dağ otlarıyla mayalanan hidromel (bal şarabı), Avrupa ve Kafkas saraylarında kıymetli bir içkidir.",
 "Gucerat ve Dekkan kıyılarında hurma özü ve pirinçten damıtılan geleneksel Hint içkisi, yalnızca Hindu ve liman pazarlarında bulunur."
];
export const ENS={
 seljuk:["Anadolu Selçuklu Devleti","I. Alaeddin Keykubad döneminde (1220-1237) kervansaraylar ve Alanya, Sinop gibi liman şehirleriyle ticaretin altın çağı yaşandı. Yüksek itibarlı tüccarlara gümrük ve güvenli geçiş ayrıcalığı tanınırdı."],
 nicaea:["İznik İmparatorluğu","Latin istilasından kaçan Bizans soyluları Laskaris hanedanıyla İznik'te devleti sürdürdü; 1261'de Konstantinopolis geri alındı."],
 trebizond:["Trabzon İmparatorluğu","1204'te kurulan Rum devleti, İpek Yolu'nun Karadeniz kapısı olarak zenginleşti ve 1461'e kadar yaşadı. Karadeniz sağanakları kış seferlerini zorlaştırırdı."],
 cilicia:["Kilikya Ermeni Krallığı","Akdeniz limanları ve Venedik-Ceneviz imtiyazlarıyla Doğu-Batı ticaretinin köprüsüydü; Ayas önemli bir limandı. Toros geçitleri kışın tipi altında kalırdı."],
 artuqid:["Artuklular","Diyarbakır, Mardin ve Hasankeyf çevresinde hüküm süren Türkmen beylikleri; köprü, medrese ve bakır madenleriyle bilinir."],
 ayyubid:["Eyyubiler / Memlükler","Selahaddin'in kurduğu hanedan Mısır ve Suriye'yi yönetti; yerini Memlükler aldı (Mısır'da 1250, Suriye'de 1260)."],
 cyprus:["Kıbrıs Krallığı (Lüzinyan)","Lüzinyan hanedanı 1192'den beri adayı yönetiyordu; ada Haçlı Doğusu ile Avrupa arasında ticaret üssüydü."],
 latin:["Latin İmparatorluğu","Dördüncü Haçlı Seferi'nden sonra Konstantinopolis'te kurulan Katolik devlet; Venedik'in ticari imtiyazlarına dayanırdı."],
 georgia:["Gürcistan Krallığı","Kraliçe Tamar döneminde (1184-1213) altın çağını yaşadı; Moğol istilasına kadar Kafkasya'nın güçlü devletiydi."],
 abbasid:["Abbasi Halifeliği","Bağdat'taki halifelik İslam dünyasının dinî merkeziydi; 1258'de Moğollar şehri alınca sona erdi."],
 jerusalem:["Kudüs Krallığı","Haçlıların kıyı devleti; Akka, Doğu-Batı ticaretinin en işlek limanlarından biriydi ve 1291'de düştü."],
 hospitaller:["Hospitaller Şövalyeleri","Hacıları koruyan ve hasta bakan askerî tarikat; Akka ve Kıbrıs'ta güçlü mülkleri ve ticaret ayrıcalıkları vardı."],
 athens:["Atina Dukalığı","Dördüncü Haçlı Seferi sonrası Frank şövalyelerin kurduğu dukalık; Akropolis'i kale olarak kullandılar."],
 byzantine:["Bizans İmparatorluğu (1261)","Konstantinopolis'in geri alınmasıyla Palaiologos hanedanı Bizans'ı yeniden kurdu; Cenevizliler ticaret ayrıcalığı kazandı."],
 ilkhanate:["İlhanlı Devleti","Hülagü'nün Bağdat'ı almasıyla kurulan Moğol devleti; Tebriz önemli bir ticaret merkezi oldu."]
 ,antioch:["Antakya Prensliği ve Trablus Kontluğu","IV. Bohemund hem Antakya'yı hem Trablus'u yönetiyordu; Haçlı Doğusu'nun kuzey kapısı ve İtalyan tüccarların uğrak yeriydi."],
 khwarazm:["Harzemşahlar (Celaleddin Mengüberti)","Moğol istilasından kaçan son Harzemşah Celaleddin, Tebriz ve Gence'ye hâkim oldu; 1231'de öldürülünce devleti dağıldı."],
 venice:["Venedik Cumhuriyeti (Girit)","Venedik 1211'den beri Girit'i yönetiyor, Kandiye'yi Doğu Akdeniz ticaretinin ana üssü yapıyordu."],
 mongol:["Moğol İmparatorluğu","1231'den itibaren Azerbaycan ve İran'a yerleşen Moğollar, 1258'de Bağdat'ı alıp İlhanlı Devleti'ne dönüştü."],
 kipchak:["Kıpçak Bozkırı / Altın Orda","Karadeniz'in kuzeyi ve İtil boyundaki bozkırlar kürk, deri ve kuzey kervanlarının kavşağıydı; 1240'larda Altın Orda'ya bağlandı."],
 rasulid:["Resûlîler","Yemen'de Taiz ve Aden'i yöneten hanedan, Hint Okyanusu ile Kızıldeniz arasındaki baharat ve buhur ticaretini denetlerdi."],
 uyunid:["Uyûnîler","Basra Körfezi kıyısındaki El-Ahsâ vahalarında hüküm süren emirlik, inci avcılığı ve kervan yollarıyla tanınırdı."],
 oman:["Umman Emirliği","Hürmüz Boğazı'nın güney kapısındaki Umman, Hint Okyanusu denizciliği ve buhur ticaretinin kadim üssüydü."],
 arab:["Arap Kabileleri (Necd)","Orta Arabistan'ın El-Yemâme vahası ve çöl yolları Hicaz ile Basra Körfezi kervanlarını birbirine bağlardı."],
 chagatai:["Çağatay / Doğu Moğolları","Mâverâünnehir ve Türkistan'daki İpek Yolu şehirleri Buhara, Semerkant ve Kaşgar üzerinden Çin ile Batı'yı buluştururdu."],
 gujarat:["Gucerat (Çaulukyalar)","Hindistan'ın batı kıyısındaki Anhilvâra ve Kanbâyat limanları pamuklu dokuma, baharat ve Hint Okyanusu ticaretinin kalbiydi."],
 yadava:["Yadava Krallığı (Dekkan)","Orta Hindistan'ın Devagiri ve Tâna limanları üzerinden Arap Denizi'ne açılan güçlü Dekkan devletiydi."],
 rajput:["Raciput Beylikleri","Kuzeybatı Hindistan'da Gucerat ile Delhi arasındaki çöl ve kale geçitlerini tutan savaşçı hanedanlardı."],
 delhi:["Delhi Sultanlığı","Kuzey Hindistan'ın en büyük İslam sultanlığı; Multan, Lahor ve Delhi üzerinden İpek Yolu ile Hint ticaretini birleştirirdi."],
 bulgar:["İkinci Bulgar İmparatorluğu","Tırnova merkezli krallık, Tuna ve Balkan geçitleriyle Karadeniz limanları arasındaki tahıl, bal ve kereste ticaretini yönetirdi."],
 epirus:["Epir Despotluğu","Arta merkezli Rum devleti, Adriyatik kıyısındaki Draç limanı üzerinden İtalya ile Balkan ticaretini bağlardı."],
  serbia:["Sırbistan Krallığı","Nemanjić hanedanı yönetiminde gümüş madenleri ve Kotor limanıyla Balkanlar ile Adriyatik arasındaki kilit krallık."],
  bosnia:["Bosna Banlığı","Dinar Alpleri'nin kalbinde gümüş, demir ve kürk ticaretiyle öne çıkan özerk banlık."],
  achaea:["Ahaya Prensliği","Dördüncü Haçlı Seferi sonrası Mora Yarımadası'nda kurulan, ipek ve şarap üretimiyle ünlü Frank prensliği."],
  ragusa:["Ragusa Cumhuriyeti","Dubrovnik merkezli, Balkan madenlerini Venedik ve Akdeniz limanlarına taşıyan deniz cumhuriyeti."],
 hungary:["Macaristan Krallığı","Tuna boyundaki Belgrad ve Erdel kapısı Braşov ile Orta Avrupa'nın gümüş, tuz ve maden ticaretini elinde tutardı."],
 makuria:["Makurya Krallığı","Dongola merkezli Hristiyan Nubya krallığı, Nil boyunca Mısır ile altın, fildişi ve buhur ticareti yapardı."],
 alodia:["Alodya Krallığı","Mavi ve Beyaz Nil kavşağındaki Soba şehrinden yönetilen Nubya krallığı, Doğu Afrika kervan yollarının durağıydı."],
 ethiopia:["Habeşistan (Zagve Hanedanı)","Aksum ve Kızıldeniz iskelesi Masavva üzerinden Aden ve Hicaz ile altın, misk ve buhur ticareti yapardı."],
 kilwa:["Kilva Sultanlığı","Doğu Afrika kıyısındaki Swahili Sultanlığı; Büyük Zimbabve altını, fildişi, kehribar ve baharatı Aden, Umman ve Hindistan limanlarına bağlardı."],
 almohad:["Muvahhidler Halifeliği","Mağrib ve Endülüs'e hükmeden halifelik; Marrâkeş, Fâs, İşbîliye ve Tûnus üzerinden Sahra altını, zeytinyağı, deri ve Endülüs ipeğini Akdeniz'e taşırdı."],
  hafsid:["Hafsîler Devleti","1229'da Ebû Zekeriyyâ Yahyâ tarafından Tunus merkezli kurulan; Akdeniz ve Sahra kervan yollarını birleştiren güçlü İfrîkıye devleti."],
 song:["Güney Song Hanedanlığı","Hangcou, Zeytun ve Kanton limanlarıyla dünyanın en yoğun deniz ticaretini yürüten Çin hanedanı; porselen, ipek ve çay üretiminde rakipsizdi."],
 jin:["Jin Hanedanlığı","Kuzey Çin'i Kaifeng ve Çangan merkezli yöneten Curçen hanedanı; kağıt, çini, demir ve İpek Yolu ticaretiyle öne çıkardı."],
 eastern_xia:["Doğu Xia Hanedanlığı","Puxian Wannu'nun 1215'te Liaodong ve Mançurya'da kurduğu Curçen devleti; Liaoyang ve Şenyang demir, tuz ve kürk yollarını tutardı."],
 kakatiya:["Kakatiya Krallığı","Doğu Dekkan'da Varangal merkezli krallık; kıymetli taşlar, pamuk dokuma ve karabiber ticaretiyle bilinirdi."],
 chola:["Çola & Pandya","Güney Hindistan kıyılarında Kaliküt ve Tanjore limanlarıyla baharat, inci ve sandal ağacı ticaretini yöneten denizci krallıklar."],
 tibet:["Tibet Beylikleri","1229'da Sakya ve yerel manastır beyliklerinin yönettiği Tibet platosu; misk, yak yünü, altın ve çay kervanlarıyla Hindistan ile Çin'i bağlardı."],
 castile:["Kastilya Krallığı","III. Fernando yönetimindeki İberya'nın en güçlü Hristiyan krallığı; yün, demir ve şarap ticaretiyle öne çıkardı."],
 portugal:["Portekiz Krallığı","Atlas Okyanusu kıyısında Lizbon limanıyla balık, tuz, zeytinyağı ve deniz ticareti yürüten krallık."],
 aragon:["Aragon Tacı","I. Jaime döneminde Barselona ve Balear adaları üzerinden Batı Akdeniz ticaretine yön veren denizci krallık."],
 sicily:["Sicilya Krallığı","İmparator II. Friedrich'in Palermo ve Napoli merkezli devleti; tahıl, ipek, kükürt ve Akdeniz deniz ticaretiyle zengindi."],
 papal:["Papalık Devleti","Orta İtalya'da Roma merkezli ruhani ve siyasi güç; parşömen, kitap ve lüks malların önemli pazarıydı."],
 genoa:["Ceneviz Cumhuriyeti","Venedik'in baş rakibi olan denizci cumhuriyet; Doğu Akdeniz ve Karadeniz kolonileriyle baharat ve ipek taşırdı."],
 florence:["Floransa Cumhuriyeti","Arno vadisinde yükselen zanaat ve bankacılık merkezi; ince çuha, ipek dokuma ve altın florin ticaretiyle Avrupa'yı Akdeniz'e bağlardı."]
};

export const CNOTE: Record<string, string> = {
  "Konya": "Selçuklu başkenti; Mevlana'nın şehri, halı ve çini ile ünlü.",
  "Kayseri": "Kervan yollarının kavşağı; Gevher Nesibe Şifahanesi ve medreseleriyle ilim şehri.",
  "Sivas": "Doğu ticaret yolunun kapısı; Şifaiye Medresesi ile tanınır.",
  "Antalya": "Selçukluların güney limanı; Akdeniz ticaretinin Anadolu kapısı.",
  "Alanya": "Keykubad'ın fethettiği, tersaneli kale şehri.",
  "Sinop": "Karadeniz'in Selçuklu limanı; tersane ve kereste ticareti.",
  "Ankara": "Sof kumaşının ve Ankara keçisinin şehri.",
  "Trabzon": "Komnenos hanedanının başkenti; İpek Yolu'nun Karadeniz limanı.",
  "Konstantinopolis": "Latin İmparatorluğu'nun başkenti; limanlarda İtalyan koloniler.",
  "Atina": "Frank dukalığının merkezi; Akropolis kale olarak kullanılır.",
  "Bağdat": "Abbasi halifelerinin şehri; bilim ve ticaretin kadim merkezi.",
  "Şam": "Eyyubi Suriyesi'nin kalbi; çelik ve dokumayla ünlü.",
  "Halep": "Kervan yollarının kavşağı; sabun ve kumaş ticareti.",
  "Kudüs": "Üç dinin kutsal şehri; hacıların yolu burada kesişir.",
  "Akka": "Doğu'nun en işlek Haçlı limanı; İtalyan koloniler mahalle mahalle bölünmüş.",
  "Nikosia": "Lüzinyan kralların başkenti; Kıbrıs şarabı ve şekeri.",
  "Tiflis": "Gürcü krallığının başkenti; Kafkasya yollarının düğümü.",
  "Musul": "Dicle kıyısında zengin tüccar şehri.",
  "Prusa": "İpek dokumacılığıyla bilinir.",
  "Smyrna": "Ege'nin limanı; incir ve üzüm ihracatı.",
  "Nikaia": "İznik İmparatorluğu'nun başkenti; çini ustalarıyla ünlü.",
  "Humus": "Asi Nehri vadisinin verimli tarım şehri.",
  "Lazkiye": "Antakya Prensliği'nin limanı; zeytinyağı ve kereste yüklenir.",
  "Antakya": "Prensliğin başkenti; Asi Nehri vadisinde kadim bir ticaret kavşağı.",
  "Trablus": "Haçlı kontluğunun liman şehri; şeker ve zeytinyağı.",
  "Beyrut": "Ibelin ailesinin kıyı şehri; Şam'ın Akdeniz kapısı.",
  "Sayda": "Küçük bir kale-liman; Haçlılar ve Eyyubiler arasında paylaşılır.",
  "Sur": "Haçlı limanı; şeker kamışı ve mor boya geleneği.",
  "Yafa": "Kudüs hacılarının çıkış limanı.",
  "Gazze": "Mısır yolunun kapısı; kervanlar burada soluklanır.",
  "Balbek": "Roma tapınaklarıyla ünlü; Şam ve Humus arasında ticaret durağı.",
  "Busra": "Hac yolunda taştan kalesi olan eski Roma kenti.",
  "Kerek": "Eyyubi şehzadesinin kalesi; hac ve Mısır yolu üzerinde.",
  "Tedmür": "Çölün ortasında antik Palmira kalıntıları; kervanların vahası.",
  "Rakka": "Fırat kıyısında eski Abbasi sarayları şehri.",
  "Ruha": "Peygamber İbrahim'in şehri; Haçlı Edessa'sı olarak da bilinir.",
  "Harran": "Bereketli ovada eski bilim ve ticaret şehri.",
  "Ayıntab": "Halep ile Anadolu arasında geçit şehri; bağlarıyla bilinir.",
  "Menbiç": "Halep'in doğusunda Fırat yolunun durağı.",
  "Samarra": "Abbasi halifelerinin eski başkenti; Dicle kıyısında kalıntılar şehri.",
  "Tikrit": "Selahaddin'in doğduğu şehir; Dicle'de kervan durağı.",
  "Hille": "Fırat şehri; Bağdat'ın güney tarım üssü.",
  "Kerbela": "Hüseyin'in türbesiyle hac şehri.",
  "Kûfe": "İslam'ın eski ilim şehri; hac yolu üzerinde.",
  "Vâsıt": "Basra yolunun ortasındaki kadim şehir.",
  "Basra": "Körfez'in kapısı; Hint Okyanusu baharatı ve inci buradan geçer.",
  "Erbil": "Kalesi ve minaresiyle bilinen eski şehir.",
  "Kerkük": "Doğu Irak'ın yol kavşağı ve tarım bölgesi.",
  "Sincar": "Dağ eteğindeki kale şehri; Musul ve Cezire yolunda.",
  "Nusaybin": "Cezire kervan yolunun eski şehri.",
  "Rodos": "Ege'nin doğusunda stratejik liman adası; İznik hâkimiyetinde.",
  "Kandiye": "Venedik'in Girit başkenti; Doğu Akdeniz ticaretinin üssü.",
  "Hanya": "Girit'in batı limanı; zeytinyağı ve şarap ihraç eder.",
  "Tebriz": "Azerbaycan'ın en büyük ticaret merkezi; halı ve ipek pazarı.",
  "Gence": "Kafkasya'nın tarım ve ipek şehri; Nizami'nin yurdu.",
  "Nahçıvan": "Aras vadisinde Azerbaycan ile Anadolu arasında durak.",
  "Hoy": "Urmiye Gölü yakınında zengin bir bölge şehri.",
  "Meraga": "Azerbaycan'da eski bir ilim ve ticaret merkezi.",
  "Erdebil": "Hazar'a yakın, dağ etekli kervan şehri.",
  "Zencan": "Hemedan–Tebriz yolunun ortasında han şehri.",
  "Hemedan": "İran'ın batı kapısı; Horasan yolunda eski başkent ve ilim şehri.",
  "Rey": "Çini ve seramiğiyle ünlü; Horasan yolunun önemli kenti.",
  "Tırnova": "İkinci Bulgar Çarlığı'nın başkenti; Balkan geçitlerinin ve tahıl-bal ticaretinin merkezi.",
  "Filibe": "Meriç vadisinde kadim Trakya şehri; gülsuyu, buğday ve Selanik–Edirne yolu durağı.",
  "Sofya": "Balkan dağ geçitlerinin kavşağı; demir, gümüş ve hayvancılıkla tanınır.",
  "Varna": "Bulgaristan'ın Karadeniz limanı; tuz, kereste ve kehribar ticaretiyle öne çıkar.",
  "Silistre": "Tuna kıyısında sınır kalesi ve nehir ticareti iskelesi.",
  "Vidin": "Tuna dirseğinde kale şehri; Orta Avrupa ile Balkanlar arasındaki kervan kapısı.",
  "Niş": "Morava vadisinin kilit şehri; gümüş madenleri ve Belgrad–Sofya yolu kavşağı.",
  "Üsküp": "Vardar vadisinde kervan kavşağı; Makedonya ile Sırbistan arasında ticaret durağı.",
  "Ohri": "Ohri Gölü kıyısında Via Egnatia durağı; el sanatları ve kürk ticareti.",
  "Draç": "Adriyatik'in başlıca limanı; Venedik camı, zeytinyağı ve tuz ticareti.",
  "Arta": "Epir Despotluğu'nun başkenti; zeytinyağı, kuru incir ve İyon Denizi limanı.",
  "Mistra": "Mora yarımadasının kalbinde ipek, zeytinyağı ve üzüm merkezi.",
  "Belgrad": "Tuna ve Sava'nın birleştiği sınır kalesi; Macaristan ile Balkanlar arasındaki kapı.",
  "Braşov": "Erdel (Transilvanya) geçitlerinin tüccar şehri; kaya tuzu, kereste ve kürk merkezi.",
  "Yaş": "Boğdan ve Kıpçak bozkırının sınırında kürk, buğday ve bal pazarı.",
  "Harezm": "Amu Derya deltasında İpek Yolu'nun eski başkenti; kürk, deri, ipek ve bozkır ticareti merkezi.",
  "Asvan": "Eyyubi Mısır'ının güney kapısı; Nil kataraktlarında Nubya kervanlarının durağı.",
  "Dongola": "Makurya Krallığı'nın başkenti; Nil kıvrımında altın, buhur ve fildişi ticareti merkezi.",
  "Soba": "Alodya Krallığı'nın başkenti; Mavi ve Beyaz Nil kavşağında kervan şehri.",
  "Aksum": "Habeşistan'ın kadim merkezi; altın, misk ve buhur yollarının kalbi.",
  "Masavva": "Habeş yaylasının Kızıldeniz iskelesi; Aden ve Hicaz ile deniz ticareti kapısı.",
  "İsfahan": "Büyük bir İran şehri; halı, dokuma ve el sanatlarıyla tanınır.",
  "Kahire": "Nil kıyısında Eyyubi sultanının şehri; El-Ezher, Baharat ve şeker ticaretinin Doğu Akdeniz'e açılan kapısı.",
  "İskenderiye": "Fenerli ünlü liman; Venedik ve Ceneviz tüccarlarının fonduklarıyla şap, buğday ve baharat ihraç eder.",
  "Dimyat": "Nil'in doğu ağzında liman ve kale; 1219'da Haçlılar aldı, 1221'de geri alındı. Şeker ve buğday ticareti yapılır.",
  "Mekke": "Hac kervanlarının kutsal merkezi; baharat, buhur ve misk ticaretinin Kızıldeniz kavşağı.",
  "Medine": "Hicaz'ın kuzey vaha şehri; Şam ve Mısır hac kervanlarının ana konaklama durağı.",
  "Aden": "Hint Okyanusu ve Kızıldeniz'i buluşturan büyük Resûlî limanı; baharat, buhur ve inci ticaretinin güney kapısı.",
  "Taiz": "Yemen dağları ve Aden Körfezi arasında Hint baharatı, kahve ve buhur ticaret kapısı.",
  "Gürgan": "Hazar Denizi'nin güneydoğu kıyısında ipek, kürk ve İran-Horasan geçit iskelesi.",
  "Nişabur": "Horasan'ın firuze, safran ve çini zanaatıyla ünlü kadim İpek Yolu metropolü.",
  "Merv": "Karakum vahasında Çin ve İran kervanlarını buluşturan büyük Horasan ticaret merkezi.",
  "Herât": "Lapis taşı, halı ve baharat yollarının kesiştiği doğu Horasan kalesi.",
  "El-Yemâme": "Orta Arabistan'ın Necd vaha ve kervan kavşağı; Hicaz ile Basra Körfezi'ni birbirine bağlar.",
  "El-Ahsâ": "Basra Körfezi kıyısında inci avcılığı, hurma bahçeleri ve kervan iskelesiyle ünlü vaha bölgesi.",
  "Umman": "Umman Denizi ve Hürmüz kapısında Hint Okyanusu baharat, inci ve buhur deniz ticaretinin merkezi.",
  "Kefe": "Kırım kıyısında Ceneviz ve Selçuklu deniz ticaretinin kuzey üssü; kürk, buğday ve tuz iskelesi.",
  "Azak": "Azak Denizi ve Don ağzında İpek Yolu'nun kuzey kapısı; kürk, kehribar ve balık ticareti merkezi.",
  "Menteşe": "Güneybatı Anadolu'nun çam balı, zeytinyağı, mermer ve Ege-Rodos deniz ticaret kapısı.",
  "Amasra": "Karadeniz kıyısında Ceneviz ve Selçuklu gemilerinin uğrak yeri; kereste ve şap iskelesi.",
  "Lâdik": "Ladik adıyla anılan Batı Anadolu dokuma, üzüm ve mermer ticaret merkezi.",
  "Kütahya": "Çini ustaları, gümüş ve şap madenleriyle ünlü Batı Anadolu kavşağı.",
  "Erzincan": "Fırat boyunda bakır işlemeciliği ve İpek Yolu kervanlarıyla tanınan Doğu Anadolu şehri.",
  "Harput": "Maden yatakları, sarp kalesi ve Yukarı Fırat kervan yollarıyla ünlü kadim belde."
};

