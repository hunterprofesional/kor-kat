# Kör Kat

Altı bodrum katı, altı fotoğraf ve tek çıkış. Oyun Türkçe. Tek başına veya kurucu dahil beş kişiyle oynanır.

## GitHub Pages’te yayımlama

1. ZIP dosyasını çıkar. GitHub’da yeni bir depo aç.
2. Çıkardığın klasörün içindekileri deponun ana dizinine sürükle. `index.html` ile `foto`, `ses` ve `vendor` birbirinin yanında olmalı. Değişiklikleri `main` dalına kaydet.
3. Depoda **Settings → Pages → Build and deployment** bölümünü aç. **Deploy from a branch** seçeneğini işaretle. Dalı **main**, klasörü **/(root)** olarak ayarlayıp **Save** düğmesine bas.
4. Pages’in gösterdiği HTTPS bağlantısını aç. Aynı bağlantıyı arkadaşlarına gönder.

Derleme veya API anahtarı gerekmez. İstersen tek dosyalı sürümü `index.html` adıyla yükleyerek de yayımlayabilirsin. Kaynak paketi fotoğrafları ve sesleri ayrı tutar.

Yerel geliştirme için klasörde `python -m http.server 8000` çalıştırıp tarayıcıdan `http://localhost:8000/` adresine gir. Doğrudan dosyaya çift tıklayarak oynamak için tüm varlıkların gömülü olduğu tek HTML sürümünü kullan.

## Oynanış

B6’da başlarsın. Yeşil tabelalı merdivenlerden yukarı çık. B1’deki yeşil çift kapının ortasına yürü. Her turda koridorlar değişir.

| Tuş | İşlev |
| --- | --- |
| W A S D | Yürü |
| Fare | Etrafa bak. Fare kilidi engellenirse basılı tutup sürükle. |
| Shift | Koş. Dayanıklılığın bitince toparlanman gerekir. |
| Q | Yerde yedi saniye boyunca yön oklarını gösterir. On iki saniyede bir kullanılır. |
| M | Keşfettiğin alanları ve çıkışı gösterir. |
| F | El fenerini açar veya kapatır. |
| Esc | Oyun menüsünü açar. Tek kişilik oyunu duraklatır. |
| Boşluk | Elendikten veya kaçtıktan sonra izlenen oyuncuyu değiştirir. |

Telefonda yatay görünüm önerilir. Sol çubukla hareket et, sağda sürükleyerek bak. Koşucu simgesi koşmayı açar ve kapatır. İzleyiciyken ekrana dokunarak oyuncu değiştir.

Her katta farklı bir takipçi belirir. Yaklaştıkça ses yükselir, uzaklaştıkça azalır. Uyarı oku sesin geldiği yönü gösterir. Mavi tabelalı sığınaklara takipçiler giremez. Herkes saklanırsa o kattaki takipçi kaybolur. Yeni bir oyuncu dışarı çıktığında bir süre sonra geri gelir. Üç canla başlarsın. Aynı katta son girdiğin sığınakta veya kat girişinde tekrar doğarsın. Yeni bir kata ilk kez vardığında eksikse bir can geri kazanırsın.

## Oda açmak

**Oda oluştur** düğmesine bas. Oyuncu adını ve bu tur için en az dört karakterlik bir şifreyi gir. Altı haneli kodu ve şifreyi arkadaşlarına ver. Onlar **Odaya katıl** ekranında aynı bilgileri girmeli. Kurucu **Oyunu başlat** düğmesine basınca yeni girişler kapanır.

Oda PeerJS üzerinden kurulur. Oyun durumu kurucunun tarayıcısında hesaplanıp WebRTC ile paylaşılır. Sekmeyi açık ve ön planda tut. Kurucu ayrılınca oda kapanır. Herkes kaçtığında veya elendiğinde sonuç ekranı açılır. Kurucu lobiye dönüp yeni tur açabilir.

Çok oyunculu oyun internet, çalışan bir eşleştirme servisi ve WebRTC bağlantısı gerektirir. Kısıtlı ağlarda eşleşme başarısız olabilir. Başka bir ağ deneyebilirsin. Eşleştirme sunucusunu değiştirmek istersen `room.js` yüklenmeden önce kendi PeerJS bağlantı ayarlarını `window.KORKAT_PEER` nesnesine koy. Kalıcı gizli anahtarları kaynak dosyalarına ekleme.

## Fotoğraf ve sesler

Altı fotoğraf özgün haliyle kullanılır. Dört takipçinin sesi yüklenen kayıtlardan gelir. B5 ve B2 önceki efektlerini kullanır. Her kayıt takipçi duyulacak kadar yaklaştığında baştan çalar ve takip uzarsa döngüye girer. Ortam sesi `ses/bina.mp3` dosyasında.

| Kat | Fotoğraf | Ses | Oyundaki kayıt |
| --- | --- | --- | --- |
| B6 | foto/1.webp | ses/1.mp3 | Beşar Esad · besar esat.mpeg |
| B5 | foto/2.webp | ses/2.mp3 | Zincir |
| B4 | foto/3.webp | ses/3.mp3 | Anne ve kız · annemin kiziyim.mpeg |
| B3 | foto/4.webp | ses/4.mp3 | Obunga · WhatsApp 12.56.28 |
| B2 | foto/5.webp | ses/5.mp3 | Motor |
| B1 | foto/6.webp | ses/6.mp3 | Kırmızı kravatlı portre · WhatsApp 12.54.31 |

**Ayarlar → Takipçi sesleri** altında sesleri dinleyebilir ve bilgisayarından kayıt seçebilirsin. Seçim yalnızca o sekmede geçerlidir. Her oyuncunun aynı kaydı duyması için paylaşma iznin olan MP3 dosyasını yukarıdaki adla paket içindeki dosyanın yerine koy ve güncellenen dosyayı GitHub’a yükle. Yayınladığın görseller ve sesler ziyaretçiler tarafından indirilebilir.

## Görüntü ve kaynaklar

En yüksek ayrıntı için WebGL açıkken **Ayarlar → Görüntü → Yüksek** seç. Gerekirse **Performans** seçeneğini kullan. Işık titremesini ve kamera salınımını kapatabilirsin. Tarayıcıda WebGL yoksa oyun daha düşük çözünürlüklü yazılım çizimine geçer.

- `world.js` kat üretimi, çarpışmalar ve takipçiler
- `render.js`, `textures.js` ve `software.js` 3B ortam, malzemeler, aydınlatma ve yedek çizim
- `game.js`, `room.js` ve `audio.js` oyun akışı, bağlantı ve ses
- `vendor` klasörü Three.js, PeerJS, yazı tipleri ve lisans bildirimleri

[GitHub Pages yayımlama kılavuzu](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [PeerJS belgeleri](https://peerjs.com/docs/)
