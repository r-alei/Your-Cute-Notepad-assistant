# Ralle Codebase Rehberi

Bu belge, Ralle projesinde hangi parçanın nerede olduğunu ve bir değişiklik yaparken hangi dosyalara bakılması gerektiğini açıklar.

## 1. Projenin özeti

Ralle; Tauri 2, Rust, React, TypeScript ve Tailwind CSS ile geliştirilmiş bir Windows masaüstü widget uygulamasıdır.

Ana davranışlar:

- Ekranın sağ alt köşesinde duran şeffaf, çerçevesiz ve always-on-top pet penceresi; küçük görünümde yalnızca karakter görünür
- Seçilebilir dört karakter: Roli, Rufi, Reli ve Rumi
- Karakterle birlikte anında değişen dört not defteri renk teması
- Karaktere tıklayınca açılan not kartı
- Genişletilebilir defter görünümü
- Doğrudan yazılabilen saat alanına sahip, her gün yeniden başlayan checklist
- Tarihli “Yakında” planları ve serbest yazılabilen “Fikirler” bölümü
- Varsayılan olarak kapalı duran “Yeni not ekle” formu ve “Etiket” altındaki kategoriler
- Kurulum sırasında ve uygulama içindeki Ayarlar menüsünden yönetilebilen Windows ile otomatik başlatma
- SQLite ile kalıcı veri saklama
- Boyut değiştirirken açık olduğu monitörde kalan pencere
- System tray üzerinden pencereyi gösterme/gizleme ve uygulamadan çıkma

## 2. Kullanılan teknoloji

| Katman | Teknoloji |
|---|---|
| Desktop runtime | Tauri 2 |
| Backend | Rust |
| Veritabanı | SQLite + `rusqlite` |
| Frontend | React 19 + TypeScript |
| Stil | Tailwind CSS 4 + `src/App.css` |
| Animasyon | CSS animasyonları + `lottie-react` |
| Build | Vite |
| Windows paketleri | NSIS `.exe` ve WiX `.msi` |

## 3. Genel mimari

```mermaid
flowchart LR
    UI["React arayüzü<br/>src/"] --> API["API köprüsü<br/>src/lib/api.ts"]
    API -->|"Tauri ortamı"| CMD["Rust komutları<br/>src-tauri/src/lib.rs"]
    API -->|"Tarayıcı önizlemesi"| LS["localStorage"]
    CMD --> DB["SQLite<br/>ralle.db"]
    CMD --> WIN["Pencere + Tray yönetimi"]
    ASSET["Pet PNG dosyaları<br/>public/pets/masters/"] --> UI
    CSS["Pet ve panel animasyonları<br/>src/App.css"] --> UI
```

Tarayıcıda `npm run dev` ile açıldığında Tauri komutları bulunmaz. Bu durumda `src/lib/api.ts`, aynı davranışı `localStorage` kullanarak taklit eder. Gerçek masaüstü uygulamasında bütün kalıcı işlemler Rust ve SQLite üzerinden çalışır.

## 4. Klasör yapısı

```text
ralle/
├─ public/
│  └─ pets/masters/          # Uygulamada kullanılan dört final karakter PNG'si
├─ src/
│  ├─ components/
│  │  ├─ NotePanel.tsx       # Bugün + Yakında + Fikirler arayüzü
│  │  └─ PetCharacter.tsx    # Pet seçimi ve karakter görsel katmanları
│  ├─ data/
│  │  └─ idleAnimation.ts    # Ortak Lottie idle/parıltı verisi
│  ├─ lib/
│  │  └─ api.ts              # React ↔ Tauri API köprüsü ve browser fallback
│  ├─ App.tsx                # Pencere modları ve ana uygulama kompozisyonu
│  ├─ App.css                # Global stil, temalar, ikonlar ve pet animasyonları
│  ├─ main.tsx               # React giriş noktası
│  └─ types.ts               # Ortak TypeScript veri tipleri
├─ src-tauri/
│  ├─ capabilities/
│  │  └─ default.json        # Tauri izinleri
│  ├─ icons/                 # Uygulama ve installer ikonları
│  ├─ windows/
│  │  └─ hooks.nsh           # NSIS otomatik başlatma kurulum kutusu
│  ├─ src/
│  │  ├─ lib.rs              # SQLite, Tauri commands, tray ve pencere yönetimi
│  │  └─ main.rs             # Rust uygulama giriş noktası
│  ├─ Cargo.toml             # Rust bağımlılıkları
│  └─ tauri.conf.json        # Pencere ve paketleme ayarları
├─ tmp/pet-sources/          # Üretim sırasında kullanılan chroma/ara pet kaynakları
├─ Loader cat.json           # İncelenen örnek Lottie dosyası; runtime'da kullanılmıyor
├─ package.json              # npm bağımlılıkları ve komutlar
├─ vite.config.ts            # Vite + React + Tailwind yapılandırması
└─ codebase.md               # Bu belge
```

`dist/`, `node_modules/` ve `src-tauri/target/` üretilen klasörlerdir; kaynak kod değildir.

## 5. Frontend dosyaları

### `src/main.tsx`

React uygulamasının başlangıç noktasıdır.

- `App` bileşenini yükler.
- Global CSS dosyasını bağlar.
- Burada iş mantığı bulunmaz.

### `src/App.tsx`

Uygulamanın ana yerleşimini ve pencere modlarını yönetir.

Pencere modları:

| Mod | Boyut | İçerik |
|---|---:|---|
| `compact` | 144 × 152 | Şeffaf zeminde yalnızca pet; görev çubuğuna yakın |
| `card` | 460 × 570 | Not kartı, avatar ve üst tema seçici |
| `notebook` | 620 × 680 | Geniş defter, avatar ve üst tema seçici |

Başlıca sorumlulukları:

- Aktif pet bilgisini `localStorage` içinde `ralle-pet` anahtarıyla saklamak
- Pet tıklamalarında pencere modunu değiştirmek
- `Escape` tuşuyla görünümü küçültmek
- `setWindowMode` aracılığıyla Rust tarafındaki pencere boyutunu değiştirmek
- Dört karakter arasındaki seçimi yönetmek
- Compact görünümde peti arka plansız ve şeffaf zeminde göstermek
- Her karakterle birlikte defterin renk temasını değiştirmek

Pencere düzenini veya petin panelin yanında nerede durduğunu değiştirmek için önce bu dosyaya bak.

### `src/components/PetCharacter.tsx`

Dört petin ortak React bileşenidir.

Burada:

- `PetId` ile doğru master PNG seçilir.
- Karaktere ait göz kapağı ve küçük efekt katmanları eklenir.
- Ortak Lottie idle katmanı yüklenir.
- Compact ve panel içi boyutlar belirlenir.
- `pets` dizisinde ad ve seçici rengi tutulur.

Pet eşleşmeleri:

| ID | Karakter | Görsel |
|---|---|---|
| `roli` | Kedi | `/pets/masters/roli-master.png` |
| `rufi` | Ejderha | `/pets/masters/rufi-master.png` |
| `reli` | Tavşan | `/pets/masters/reli-master.png` |
| `rumi` | Filiz yaratığı | `/pets/masters/rumi-master.png` |

Yeni bir pet eklemek için:

1. `src/types.ts` içindeki `PetId` union tipini güncelle.
2. Bu dosyadaki `pets` dizisine ekle.
3. Petin master görsel katmanını burada oluştur.
4. Animasyon class’larını `src/App.css` içine ekle.
5. PNG dosyasını `public/pets/masters/` içine koy.

### `src/App.css`

Tailwind dışında kalan global ve animasyon odaklı CSS burada bulunur.

İçerdiği ana bölümler:

- Şeffaf pencere ve scrollbar ayarları
- Tauri drag/no-drag bölgeleri
- Kağıt dokusu
- Dört karaktere ait defter renk değişkenleri
- Metinlerin okunabilirliğini düzenleyen tipografi
- Dairesel düğmelerde SVG ikonlarını tam ortalayan ortak ikon sistemi
- Panel açılış animasyonu
- Ortak nefes animasyonu
- Roli göz kırpma
- Rufi salınım, göz kırpma ve parıltı
- Reli rüya salınımı, göz kırpma, ay parıltısı ve yıldızlar
- Rumi squish, göz kırpma, filiz parıltısı ve yapraklar
- `prefers-reduced-motion` erişilebilirlik davranışı

Karakterlerin yüzüne oturan göz kapağı koordinatları bu dosyadadır. Master PNG değişirse göz koordinatlarının da yeniden ayarlanması gerekir.

### `src/components/NotePanel.tsx`

Defterin bütün kullanıcı arayüzünü içerir.

Üç ana görünüm:

- `daily`: “Bugün”
- `upcoming`: “Yakında”
- `idea`: “Minik Fikirler”

“Bugün” özellikleri:

- Günün tarihini gösterir.
- Saatli veya saatsiz günlük madde ekler.
- Maddeleri saate göre sıralar.
- Her maddeyi checkbox ile işaretler.
- Tamamlanan/toplam sayısını ve yüzde ilerlemesini gösterir.
- Aynı rutin bir sonraki gün yeniden işaretsiz görünür.

“Minik Fikirler” özellikleri:

- Çok satırlı serbest içerik kabul eder.
- Etiket seçilebilir.
- Kart görünümünde listelenir.
- Düzenlenebilir ve silinebilir.

“Yakında” özellikleri:

- Tek seferlik planları tarih ve isteğe bağlı saatle saklar.
- Planları tarih ve saate göre sıralar.
- Saat `09:30` biçiminde doğrudan yazılır; `9:30` gibi girişler otomatik düzeltilir.

Ortak özellikler:

- Etiket seçme ve geniş görünümde yeni etiket oluşturma
- “Yeni not ekle” düğmesiyle açılıp kapanan not yazma alanı
- “Etiket” düğmesi altında açılan Kişisel/İş gibi kategori seçenekleri
- Üst başlıkta avatar ve karakter/tema seçimi
- Üstteki Ayarlar menüsünde “Windows ile birlikte aç” anahtarı
- Roli için krem, Rufi için şeftali, Reli için lavanta ve Rumi için nane defter paleti
- Artı, kapat ve genişlet düğmelerinde ortalanmış SVG ikonları
- Günlük liste boşken tekrarlayan ilerleme/özet metnini göstermeme
- Düzenleme modalı
- Hata ve yüklenme durumları
- Küçük kartta ilk beş kaydı gösterme
- Geniş deftere geçme

Panelin görünümünü, metinlerini veya not kullanım akışını değiştirmek için ana dosya budur.

### `src/lib/api.ts`

Frontend ile veri katmanı arasındaki tek giriş noktasıdır.

Tauri içindeyken `invoke(...)` kullanır. Normal browser/Vite önizlemesinde `localStorage` kullanır.

Export edilen fonksiyonlar:

| Fonksiyon | Görev |
|---|---|
| `listNotes(day)` | Günlük, yaklaşan ve fikir kayıtlarını getirir |
| `createNote(...)` | Günlük, yaklaşan veya fikir kaydı oluşturur |
| `updateNote(note)` | İçerik, tür, tarih, saat ve etiketleri günceller |
| `setDailyCompleted(...)` | Bir günlük maddeyi yalnızca belirtilen gün için işaretler |
| `deleteNote(id)` | Kaydı siler |
| `listTags()` | Etiketleri getirir |
| `createTag(...)` | Yeni etiket oluşturur |
| `setWindowMode(mode)` | Tauri penceresinin boyutunu değiştirir |
| `localDay()` | Yerel saate göre `YYYY-MM-DD` üretir |

Browser preview anahtarları:

| Anahtar | İçerik |
|---|---|
| `ralle-preview-items-v2` | Günlük, yaklaşan ve fikir kayıtları |
| `ralle-preview-daily-completions` | Gün bazlı tik kayıtları |
| `ralle-preview-tags` | Etiketler |
| `ralle-preview-notes` | Eski preview verisi; yalnızca migration kaynağı |

API isimleri veya Rust command argümanları değişirse bu dosya ile `src-tauri/src/lib.rs` birlikte güncellenmelidir.

### `src/types.ts`

Frontend genelinde kullanılan ortak veri tipleri:

```ts
type PetId = "roli" | "rufi" | "reli" | "rumi";
type NoteKind = "daily" | "upcoming" | "idea";
```

`Note` alanları:

- `id`
- `content`
- `kind`
- `scheduled_date`
- `scheduled_time`
- `completed`
- `created_at`
- `updated_at`
- `tags`

`completed`, günlük maddeler için ekranda seçilen güne göre hesaplanan bir değerdir. Kalıcı görevin kendi alanı değildir.

### `src/data/idleAnimation.ts`

Petlerin arkasındaki ortak, küçük Lottie idle/parıltı animasyon verisini içerir.

Karaktere özgü animasyonlar bu dosyada değil, `PetCharacter.tsx` ve `App.css` içindedir.

## 6. Rust ve Tauri tarafı

### `src-tauri/src/main.rs`

Platforma göre `ralle_lib::run()` çağıran küçük uygulama giriş noktasıdır. Asıl mantık `lib.rs` içindedir.

### `src-tauri/src/lib.rs`

Backend’in ana dosyasıdır.

Sorumlulukları:

1. SQLite veritabanını açmak ve migrate etmek
2. Tauri command’larını sunmak
3. Günlük tik mantığını yönetmek
4. Pencereyi sağ alta konumlandırmak
5. Compact/card/notebook boyutlarını uygulamak
6. System tray oluşturmak
7. Pencere kapatıldığında uygulamayı sonlandırmak yerine gizlemek
8. Backend unit testlerini barındırmak

### Tauri command listesi

| Command | Görev |
|---|---|
| `create_note` | Günlük madde veya fikir oluşturur |
| `list_notes` | Bir gün için kayıtları ve tik durumlarını getirir |
| `update_note` | İçerik, saat, tür ve etiketleri günceller |
| `set_daily_completed` | Günlük tik kaydını ekler veya kaldırır |
| `delete_note` | Notu ve ilişkili verileri siler |
| `list_tags` | Etiketleri getirir |
| `create_tag` | Etiket oluşturur |
| `set_window_mode` | Pencere boyutunu ve sağ alt konumunu günceller |
| `toggle_window` | Pencereyi gösterir veya gizler |

Yeni bir command eklenirse üç yer kontrol edilmelidir:

1. Fonksiyonun üstünde `#[tauri::command]`
2. `tauri::generate_handler![...]` listesi
3. `src/lib/api.ts` içindeki frontend çağrısı

### Pencere ve tray davranışı

Pencere konumu `position_bottom_right` tarafından aktif monitörün çalışma alanına göre hesaplanır.
Pencere modu değişirken önce mevcut monitör kaydedilir; boyut değişiminden sonra pencere aynı monitörün sağ altına yerleştirilir.

Tray davranışı:

- Sol tık: pencereyi göster/gizle
- Sağ tık: menüyü aç
- `Ralle'den çık`: uygulamayı tamamen sonlandır

Normal pencere kapatma isteği yakalanır ve pencere gizlenir. Uygulama tray’de çalışmaya devam eder.

### `src-tauri/tauri.conf.json`

Ana pencere ayarları:

- `alwaysOnTop: true`
- `decorations: false`
- `skipTaskbar: true`
- `transparent: true`
- `resizable: false`
- İlk boyut: 152 × 160

Build ayarları:

- Dev URL: `http://localhost:1420`
- Frontend çıktısı: `../dist`
- Ürün adı: `Ralle`
- Identifier: `com.ralle.app`

### `src-tauri/capabilities/default.json`

Tauri güvenlik ve yetki izinleri burada tutulur. Yeni bir Tauri plugin veya korumalı API kullanılırsa gerekli izin bu dosyaya eklenmelidir.

## 7. SQLite veri modeli

Veritabanı dosyası Rust tarafında:

```text
app.path().app_data_dir()/ralle.db
```

ile oluşturulur. Yol işletim sistemi ve uygulama identifier’ına göre Tauri tarafından belirlenir.

### `notes`

| Alan | Açıklama |
|---|---|
| `id` | Primary key |
| `content` | Kullanıcı içeriği |
| `is_task` | Eski sürüm uyumluluğu için tutulan alan |
| `completed` | Eski sürüm uyumluluğu için tutulan alan |
| `kind` | `daily`, `upcoming` veya `idea` |
| `scheduled_time` | Opsiyonel `HH:MM` |
| `scheduled_date` | “Yakında” planları için `YYYY-MM-DD` |
| `created_at` | Oluşturulma zamanı |
| `updated_at` | Son güncelleme zamanı |

### `daily_completions`

Günlük görev ile o güne ait tik bilgisini birbirinden ayırır.

| Alan | Açıklama |
|---|---|
| `note_id` | Günlük madde |
| `day` | Yerel gün, `YYYY-MM-DD` |
| `completed_at` | Tik zamanı |

Primary key: `(note_id, day)`

Bu yapı sayesinde:

- Görev silinmeden her gün tekrar kullanılabilir.
- Bugünün tiki yarını etkilemez.
- Geçmiş günlerin tamamlanma bilgisi korunur.

### `tags`

- `id`
- `name`
- `color`

`name` benzersizdir.

### `note_tags`

Notlar ve etiketler arasındaki many-to-many ilişki tablosudur.

Primary key: `(note_id, tag_id)`

### Migration

`PRAGMA user_version = 2` kullanılır.

Eski sürümden geçerken:

- `is_task = 1` kayıtları `daily` olur.
- Diğer kayıtlar `idea` olur.
- `scheduled_time` alanı eklenir.
- `scheduled_date` alanı eklenir.
- `daily_completions` tablosu oluşturulur.
- İçerik ve etiket ilişkileri korunur.

Migration kodu `initialize_database` fonksiyonundadır ve tekrar çalıştırılabilir olacak şekilde tasarlanmıştır.

## 8. Pet görselleri ve animasyonlar

Final runtime görselleri:

```text
public/pets/masters/
├─ roli-master.png
├─ rufi-master.png
├─ reli-master.png
└─ rumi-master.png
```

Üretim kaynakları ve chroma dosyaları:

```text
tmp/pet-sources/
```

Bu ara dosyalar `public` altında değildir; bu nedenle installer içine kopyalanmaz.

Karakter animasyon dağılımı:

| Karakter | Efektler |
|---|---|
| Roli | Nefes + çift göz kırpma |
| Rufi | Nefes + mikro salınım + göz kırpma + sıcak parıltı |
| Reli | Sakin salınım + göz kırpma + ay parıltısı + rüya yıldızları |
| Rumi | Squish + göz kırpma + filiz parıltısı + minik yapraklar |

Görsel dosyaları değiştirirken:

- Kare tuval ve şeffaf arka plan korunmalı.
- Karakter merkezde olmalı.
- CSS göz kapağı koordinatları tekrar test edilmeli.
- Compact ve card görünümlerinde ayrı ayrı kontrol yapılmalı.

## 9. Çalıştırma ve build

### Browser/Vite önizlemesi

```powershell
npm run dev
```

Bu modda SQLite kullanılmaz; `localStorage` fallback çalışır.

### Gerçek Tauri geliştirme uygulaması

```powershell
npm run tauri dev
```

SQLite, tray, şeffaf pencere ve always-on-top davranışlarını test etmek için bu mod kullanılmalıdır.

### Frontend build

```powershell
npm run build
```

TypeScript kontrolü yapar ve `dist/` üretir.

### Rust kontrolleri

```powershell
cd src-tauri
cargo check
cargo test
```

Mevcut testler:

- Eski veritabanı şemasının veri kaybetmeden migrate edilmesi
- Günlük tikin yalnızca seçilen güne ait olması
- Tarih ve saat doğrulaması

### Windows paket build’i

```powershell
npm run tauri build
```

Debug paket için:

```powershell
npm run tauri build -- --debug
```

Debug çıktıları:

```text
src-tauri/target/debug/ralle.exe
src-tauri/target/debug/bundle/msi/Ralle_0.1.1_x64_en-US.msi
src-tauri/target/debug/bundle/nsis/Ralle_0.1.1_x64-setup.exe
```

Release çıktıları:

```text
src-tauri/target/release/ralle.exe
src-tauri/target/release/bundle/msi/Ralle_0.1.1_x64_en-US.msi
src-tauri/target/release/bundle/nsis/Ralle_0.1.1_x64-setup.exe
```

### Kurulum paketinin güncelliği

- EXE/MSI paketi yalnızca derlendiği andaki kaynak kodunu içerir.
- Kaynak kodundaki son değişikliklerin pakete girmesi için yeniden `npm run tauri build` çalıştırılmalıdır.
- Mevcut bir kurulumu güncellemek için `package.json` ve `src-tauri/tauri.conf.json` içindeki sürüm numarası birlikte artırılmalıdır.
- Kurulum paketi geliştirme sırasında yazılmış notları içine gömmez. Temiz kurulum boş veritabanıyla başlar; aynı identifier ile yapılan sürüm yükseltmesinde mevcut SQLite verileri korunur.
- NSIS kurulumundaki “Windows açıldığında Ralle'yi başlat” kutusu varsayılan olarak işaretlidir.
- Aynı ayar uygulama içindeki üst dişli simgesinden sonradan açılıp kapatılabilir.

Build sırasında `ralle.exe` açıksa Windows dosyayı kilitler ve build başarısız olabilir. Önce çalışan geliştirme uygulamasını kapat.

## 10. Sık yapılan değişiklikler

### Panel metni veya görünümü

- `src/components/NotePanel.tsx`
- Gerekirse `src/App.css`

### Yeni not alanı veya yeni kayıt türü

- `src/types.ts`
- `src/components/NotePanel.tsx`
- `src/lib/api.ts`
- `src-tauri/src/lib.rs`
- SQLite migration ve testleri

### Pencere boyutu

İki taraf birlikte güncellenmelidir:

- `src-tauri/src/lib.rs` içindeki `apply_window_mode`
- Başlangıç boyutu için `src-tauri/tauri.conf.json`

### Pet görünümü

- Görsel: `public/pets/masters/`
- React katmanı: `src/components/PetCharacter.tsx`
- Animasyon ve koordinatlar: `src/App.css`

### Karakter seçici

- Karakter listesi ve rengi: `src/components/PetCharacter.tsx`
- Yerleşim: `src/App.tsx`
- ID tipi: `src/types.ts`

### Tray menüsü

- `src-tauri/src/lib.rs` içindeki `create_tray`

### Uygulama ikonları

- `src-tauri/icons/`
- Kullanılan ikon listesi: `src-tauri/tauri.conf.json`

## 11. Korunması gereken kurallar

- Günlük tik durumu `notes.completed` alanına yazılmamalı; `daily_completions` kullanılmalı.
- Frontend yerel günü `localDay()` ile üretmeli; UTC tarih kesilerek kullanılmamalı.
- Rust command parametreleri değişirse `src/lib/api.ts` aynı anda güncellenmeli.
- Eski kullanıcı verisini silen migration yazılmamalı.
- Final pet PNG’leri `public/pets/masters/` dışına taşınmamalı.
- Chroma ve üretim ara dosyaları `public/` içine geri konmamalı.
- Drag edilebilir başlık alanındaki tıklanabilir kontroller `no-drag` bölgesinde kalmalı.
- `prefers-reduced-motion` davranışı korunmalı.
- Pencere kapatma işlemi tray kullanımını bozacak şekilde doğrudan uygulamayı sonlandırmamalı.

## 12. Bilinen build uyarıları

Şu uyarılar mevcut build’i durdurmaz:

- `lottie-web`, kendi dağıtım kodunda `eval` kullandığı için Vite uyarısı
- Frontend JavaScript chunk’ının 500 kB sınırını aşması
- `com.ralle.app` identifier’ının macOS `.app` uzantısıyla benzer olması

Proje Windows odaklıdır. Identifier değiştirilirse Tauri app data yolu değişebileceğinden mevcut kullanıcı verisinin taşınması ayrıca planlanmalıdır.
