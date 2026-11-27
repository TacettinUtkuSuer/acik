'use strict';

/* ================== Genel ayarlar ================== */
const BUTCE = 20;
const KISI = 5;
const API = (window.CONFIG && window.CONFIG.API_URL) || '';
const $app = document.getElementById('app');

/* ================== Yardımcılar ================== */
function el(tag, props, ...cocuklar) {
  const e = document.createElement(tag);
  if (props) {
    for (const k in props) {
      const v = props[k];
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') e.className = v;
      else if (k === 'text') e.textContent = v;
      else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
      else if (k in e && k !== 'list') e[k] = v;
      else e.setAttribute(k, v);
    }
  }
  for (const c of cocuklar.flat()) {
    if (c === null || c === undefined || c === false) continue;
    e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return e;
}

const depo = {
  al(k, v) { try { const x = localStorage.getItem(k); return x === null ? v : JSON.parse(x); } catch (e) { return v; } },
  koy(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* yok say */ } },
  sil(k) { try { localStorage.removeItem(k); } catch (e) { /* yok say */ } }
};

const bekle = ms => new Promise(r => setTimeout(r, ms));

let toastZaman;
function toast(mesaj) {
  const t = document.getElementById('toast');
  t.textContent = mesaj;
  t.classList.add('goster');
  clearTimeout(toastZaman);
  toastZaman = setTimeout(() => t.classList.remove('goster'), 2400);
}

async function api(islem, veri = {}, tekrar = 2) {
  if (!API || API.indexOf('BURAYA') !== -1) {
    throw new Error('Kurulum tamamlanmamış: config.js içindeki API_URL ayarlanmalı.');
  }
  for (let d = 0; d <= tekrar; d++) {
    try {
      const r = await fetch(API, { method: 'POST', body: JSON.stringify(Object.assign({ islem }, veri)) });
      const j = await r.json();
      if (!j.ok) { const e = new Error(j.hata || 'Bir hata oluştu.'); e.sunucu = true; throw e; }
      return j;
    } catch (e) {
      if (e.sunucu) throw e;
      if (d < tekrar) await bekle(800 * (d + 1));
    }
  }
  throw new Error('Bağlantı kurulamadı. İnternetini kontrol edip tekrar dene.');
}

async function kopyala(metin) {
  try {
    await navigator.clipboard.writeText(metin);
    toast('Kopyalandı');
  } catch (e) {
    window.prompt('Kopyalamak için seç:', metin);
  }
}

function linkAdresi(kod) {
  return location.href.split('#')[0] + '#/' + kod;
}

// Oyun şifresi koda yazılmaz; admin paneli açılırken sunucudan gelir.
let oyunSifresi = '';

function whatsapp(isim, kod) {
  let mesaj = `Merhaba ${isim}! 20 TL Bütçe oyunu için puan verme linkin:\n${linkAdresi(kod)}`;
  if (oyunSifresi) mesaj += `\nŞifre: ${oyunSifresi}`;
  return 'https://wa.me/?text=' + encodeURIComponent(mesaj);
}

function ekran(...cocuklar) {
  $app.replaceChildren(...cocuklar.flat().filter(c => c !== null && c !== undefined && c !== false));
  window.scrollTo(0, 0);
}

function hataEkrani(mesaj, tekrarFn) {
  ekran(el('div', { class: 'giris' },
    el('h1', { text: 'Bir sorun var' }),
    el('p', { class: 'soluk', text: mesaj }),
    tekrarFn ? el('button', { class: 'tam', onclick: tekrarFn, text: 'Tekrar dene' }) : null
  ));
}

/**
 * Şifre ekranı. Kaydedilmiş şifre varsa önce onu dener.
 * yukle(sifre) başarılı olursa sonucu döndürür; şifre yanlışsa hata fırlatır.
 */
async function sifreliAc({ anahtar, baslik, aciklama, yukle, goster }) {
  const kayitli = depo.al(anahtar, '');
  if (kayitli) {
    ekran(el('div', { class: 'yukleniyor', text: 'Yükleniyor…' }));
    try {
      const veri = await yukle(kayitli);
      return goster(veri, kayitli);
    } catch (e) {
      if (!/[şŞ]ifre/.test(e.message)) return hataEkrani(e.message, () => sifreliAc({ anahtar, baslik, aciklama, yukle, goster }));
      depo.sil(anahtar);
    }
  }
  const giris = el('input', { type: 'password', placeholder: 'Şifre', autocomplete: 'current-password', enterKeyHint: 'go' });
  const hata = el('div', { class: 'hata-yazi' });
  const buton = el('button', { class: 'tam', type: 'submit', text: 'Giriş' });
  const form = el('form', {
    onsubmit: async (ev) => {
      ev.preventDefault();
      const sifre = giris.value.trim();
      if (!sifre) return;
      buton.disabled = true; buton.textContent = 'Kontrol ediliyor…'; hata.textContent = '';
      try {
        const veri = await yukle(sifre);
        depo.koy(anahtar, sifre);
        goster(veri, sifre);
      } catch (e) {
        hata.textContent = e.message;
        buton.disabled = false; buton.textContent = 'Giriş';
      }
    }
  }, el('div', { class: 'alan' }, giris), buton, hata);

  ekran(el('div', { class: 'giris' },
    el('div', { class: 'logo', text: '20₺' }),
    el('h1', { text: baslik }),
    el('p', { class: 'soluk', text: aciklama }),
    form
  ));
  giris.focus();
}

/* ================== Yönlendirme ================== */
let ayrilUyarisi = null;
window.addEventListener('beforeunload', (e) => {
  if (ayrilUyarisi && ayrilUyarisi()) { e.preventDefault(); e.returnValue = ''; }
});

function rota() {
  ayrilUyarisi = null;
  const yol = decodeURIComponent(location.hash.replace(/^#\/?/, '')).trim();
  if (yol === '') return oyunAc();
  if (yol.toLowerCase() === 'admin') return adminAc();
  return oyAc(yol.toLowerCase());
}
window.addEventListener('hashchange', rota);

/* ================== OY EKRANI ================== */
function oyAc(kod) {
  sifreliAc({
    anahtar: 'sifre_oyun',
    baslik: 'Puan Ver',
    aciklama: 'Sana gönderilen şifreyi gir.',
    yukle: (sifre) => api('oyBilgi', { sifre, kod }),
    goster: (veri, sifre) => oyEkrani(kod, sifre, veri)
  });
}

function oyEkrani(kod, sifre, veri) {
  const taslakAnahtar = 'taslak_' + kod;
  const kayitli = {};
  veri.kisiler.forEach(k => { kayitli[k.isim] = k.puan; });
  const puanlar = Object.assign({}, kayitli);

  // Kaydedilmemiş taslak varsa geri yükle
  const taslak = depo.al(taslakAnahtar, null);
  if (taslak && !veri.kilitli) {
    for (const ad in taslak) if (ad in puanlar) puanlar[ad] = taslak[ad];
  }

  const kirliMi = () => veri.kisiler.some(k => (puanlar[k.isim] ?? null) !== (kayitli[k.isim] ?? null));
  ayrilUyarisi = kirliMi;

  const durum = el('div', { class: 'durum' });
  const kaydetBtn = el('button', { text: 'Kaydet', onclick: kaydet });
  let kaydediliyor = false;

  function durumGuncelle(mesaj, sinif) {
    const kirli = kirliMi();
    if (mesaj) { durum.textContent = mesaj; durum.className = 'durum ' + (sinif || ''); }
    else if (kirli) { durum.textContent = 'Kaydedilmemiş değişiklik var'; durum.className = 'durum kirli'; }
    else { durum.textContent = 'Tüm puanlar kayıtlı'; durum.className = 'durum'; }
    kaydetBtn.disabled = veri.kilitli || kaydediliyor || !kirli;
    if (kirli) depo.koy(taslakAnahtar, puanlar); else depo.sil(taslakAnahtar);
  }

  async function kaydet() {
    kaydediliyor = true;
    kaydetBtn.textContent = 'Kaydediliyor…';
    durumGuncelle('Kaydediliyor…');
    try {
      await api('oyKaydet', { sifre, kod, puanlar }, 3);
      veri.kisiler.forEach(k => { kayitli[k.isim] = puanlar[k.isim] ?? null; });
      kaydediliyor = false;
      kaydetBtn.textContent = 'Kaydet';
      durumGuncelle('Kaydedildi ✓', 'tamam');
      toast('Puanların kaydedildi');
    } catch (e) {
      kaydediliyor = false;
      kaydetBtn.textContent = 'Tekrar dene';
      durumGuncelle(e.message, 'kirli');
      kaydetBtn.disabled = false;
    }
  }

  function kisiKarti(k) {
    const puanYazi = el('span', { class: 'kisi-puan' });
    const butonlar = [];
    function ciz() {
      const p = puanlar[k.isim];
      puanYazi.replaceChildren(p ? el('b', { text: p }) : 'puan yok');
      butonlar.forEach((b, i) => b.classList.toggle('secili', p === i + 1));
    }
    for (let i = 1; i <= 10; i++) {
      butonlar.push(el('button', {
        type: 'button', text: i, disabled: veri.kilitli, 'aria-label': `${k.isim}: ${i} puan`,
        onclick: () => {
          puanlar[k.isim] = puanlar[k.isim] === i ? null : i;
          ciz(); durumGuncelle();
        }
      }));
    }
    ciz();
    return el('div', { class: 'kart kisi', 'data-ad': k.isim.toLocaleLowerCase('tr') },
      el('div', { class: 'kisi-ust' }, el('span', { class: 'kisi-ad', text: k.isim }), puanYazi),
      el('div', { class: 'puanlar' }, butonlar)
    );
  }

  const kartlar = veri.kisiler.map(kisiKarti);
  const liste = el('div', null, kartlar);

  let arama = null;
  if (veri.kisiler.length > 12) {
    arama = el('div', { class: 'alan' }, el('input', {
      type: 'search', placeholder: 'İsim ara…',
      oninput: (e) => {
        const q = e.target.value.trim().toLocaleLowerCase('tr');
        kartlar.forEach(k => { k.style.display = !q || k.dataset.ad.includes(q) ? '' : 'none'; });
      }
    }));
  }

  ekran(
    el('div', { class: 'ust' },
      el('div', null, el('h1', { text: 'Merhaba, ' + veri.isim }),
        el('div', { class: 'soluk', text: 'İstediğin kişilere 1–10 arası puan ver. Boş bıraktıkların hesaba katılmaz.' }))
    ),
    veri.kilitli ? el('div', { class: 'bant uyari', text: 'Oylama kilitlendi. Puanların görünüyor ama artık değiştirilemez.' }) : null,
    !veri.kilitli ? el('div', { class: 'bant bilgi', text: 'Seçili puana tekrar dokunursan silinir. Dilediğin zaman linke tekrar girip değiştirebilirsin.' }) : null,
    veri.kisiler.length === 0 ? el('p', { class: 'soluk', text: 'Henüz listede kişi yok.' }) : null,
    arama,
    liste,
    el('div', { class: 'alt-bar' }, el('div', { class: 'alt-bar-ic' }, durum, kaydetBtn))
  );
  durumGuncelle();
}

/* ================== ADMIN ================== */
function adminAc() {
  sifreliAc({
    anahtar: 'sifre_admin',
    baslik: 'Admin Girişi',
    aciklama: 'Link oluşturmak ve oylamayı yönetmek için admin şifresini gir.',
    yukle: (sifre) => api('adminBilgi', { sifre }),
    goster: (veri, sifre) => adminEkrani(sifre, veri)
  });
}

function adminEkrani(sifre, veri) {
  oyunSifresi = veri.oyunSifre || '';
  async function yenile() {
    try { adminEkrani(sifre, await api('adminBilgi', { sifre })); }
    catch (e) { toast(e.message); }
  }

  // Yeni link formu
  const isimInput = el('input', { placeholder: 'Ör. Ahmet', autocomplete: 'off' });
  const kisiSec = el('select', null,
    el('option', { value: '', text: '— Listede değil —' }),
    veri.kisiler.map(k => el('option', { value: k, text: k }))
  );
  kisiSec.addEventListener('change', () => { if (kisiSec.value && !isimInput.value.trim()) isimInput.value = kisiSec.value; });
  const sonucKutu = el('div');
  const olusturBtn = el('button', { class: 'tam', type: 'submit', text: 'Link oluştur' });
  const formHata = el('div', { class: 'hata-yazi' });

  const form = el('form', {
    onsubmit: async (ev) => {
      ev.preventDefault();
      const isim = isimInput.value.trim();
      if (!isim) { formHata.textContent = 'İsim gir.'; return; }
      olusturBtn.disabled = true; olusturBtn.textContent = 'Oluşturuluyor…'; formHata.textContent = '';
      try {
        const r = await api('linkOlustur', { sifre, isim, kisi: kisiSec.value }, 0);
        const yeni = await api('adminBilgi', { sifre });
        adminEkrani(sifre, yeni);
        toast('Link oluşturuldu');
        const kutu = document.getElementById('yeni-link');
        if (kutu) kutu.replaceChildren(yeniLinkKutusu(isim, r.kod));
      } catch (e) {
        formHata.textContent = e.message;
        olusturBtn.disabled = false; olusturBtn.textContent = 'Link oluştur';
      }
    }
  },
    el('div', { class: 'alan' }, el('label', { text: 'Listedeki kişi (kendi adı oy ekranında gizlenir)' }), kisiSec),
    el('div', { class: 'alan' }, el('label', { text: 'Görünecek isim' }), isimInput),
    olusturBtn, formHata
  );
  sonucKutu.id = 'yeni-link';

  function yeniLinkKutusu(isim, kod) {
    return el('div', { class: 'kart', style: 'border-color: var(--ana)' },
      el('h2', { text: isim + ' için link hazır' }),
      el('div', { class: 'link-kutu', text: linkAdresi(kod) }),
      el('div', { class: 'satir' },
        el('button', { class: 'ikincil', type: 'button', text: 'Kopyala', onclick: () => kopyala(linkAdresi(kod)) }),
        el('a', { class: 'buton', href: whatsapp(isim, kod), target: '_blank', rel: 'noopener', text: 'WhatsApp' })
      )
    );
  }

  // Kilit
  const kilitBtn = el('button', {
    class: veri.kilitli ? '' : 'ikincil', text: veri.kilitli ? 'Kilidi aç' : 'Kilitle',
    onclick: async () => {
      const yeni = !veri.kilitli;
      if (yeni && !confirm('Oylama kilitlensin mi? Kimse puanını değiştiremeyecek.')) return;
      kilitBtn.disabled = true;
      try { await api('kilit', { sifre, kilitli: yeni }); toast(yeni ? 'Oylama kilitlendi' : 'Oylama açıldı'); yenile(); }
      catch (e) { toast(e.message); kilitBtn.disabled = false; }
    }
  });

  // Link listesi
  const verenSayisi = veri.linkler.filter(l => l.sonOy).length;
  const linkSatirlari = veri.linkler.slice().reverse().map(l => el('div', { class: 'link-satir' },
    el('div', { class: 'link-ust' },
      el('div', null,
        el('div', { class: 'link-ad', text: l.isim }),
        l.kisi && l.kisi !== l.isim ? el('div', { class: 'soluk', text: 'Listede: ' + l.kisi }) : null,
        !l.sutunVar ? el('div', { class: 'hata-yazi', text: 'Tablodaki sütunu bulunamadı!' }) : null
      ),
      l.sonOy
        ? el('span', { class: 'cip verdi', text: 'Oy verdi ✓' })
        : el('span', { class: 'cip vermedi', text: 'Henüz vermedi' })
    ),
    el('div', { class: 'link-butonlar' },
      el('button', { class: 'ikincil kucuk', text: 'Kopyala', onclick: () => kopyala(linkAdresi(l.kod)) }),
      el('a', { class: 'buton kucuk', style: 'min-height:36px;padding:6px 12px;font-size:.88rem;border-radius:10px', href: whatsapp(l.isim, l.kod), target: '_blank', rel: 'noopener', text: 'WhatsApp' }),
      el('button', {
        class: 'tehlike kucuk', text: 'Sil',
        onclick: async (ev) => {
          if (!confirm(`${l.isim} linki ve verdiği tüm puanlar silinsin mi?`)) return;
          ev.target.disabled = true;
          try { await api('linkSil', { sifre, kod: l.kod }, 0); toast('Silindi'); yenile(); }
          catch (e) { toast(e.message); ev.target.disabled = false; }
        }
      })
    )
  ));

  ekran(
    el('div', { class: 'ust' },
      el('h1', { text: 'Admin Paneli' }),
      el('button', { class: 'ikincil kucuk', text: 'Çıkış', onclick: () => { depo.sil('sifre_admin'); adminAc(); } })
    ),
    veri.tekrarlar.length ? el('div', { class: 'bant uyari', text: 'Tabloda aynı isim birden fazla kez var: ' + veri.tekrarlar.join(', ') + '. İsimleri farklılaştır.' }) : null,
    el('div', { class: 'kart' }, el('h2', { text: 'Yeni link oluştur' }), form),
    sonucKutu,
    el('div', { class: 'kart' },
      el('div', { class: 'anahtar' },
        el('div', null,
          el('h2', { text: 'Oylama', style: 'margin-bottom:2px' }),
          el('div', { class: 'soluk', text: veri.kilitli ? 'Kilitli — puanlar değiştirilemez' : 'Açık — herkes puan verebilir' })),
        kilitBtn)
    ),
    el('div', { class: 'kart' },
      el('div', { class: 'anahtar', style: 'margin-bottom:4px' },
        el('h2', { text: `Linkler (${verenSayisi}/${veri.linkler.length} oy verdi)`, style: 'margin:0' }),
        el('button', { class: 'ikincil kucuk', text: 'Yenile', onclick: yenile })),
      veri.linkler.length ? linkSatirlari : el('p', { class: 'soluk', text: 'Henüz link oluşturulmadı.' })
    ),
    el('p', { class: 'soluk', text: `Listede ${veri.kisiler.length} kişi var. Yeni kişiyi tablonun A sütununun sonuna eklemen yeterli.` })
  );
}

/* ================== OYUN ================== */
const OYUN_ANAHTAR = 'oyun_durum';

function oyunAc() {
  sifreliAc({
    anahtar: 'sifre_oyun',
    baslik: '20 TL Bütçe',
    aciklama: 'Açık artırma oyununu kurmak için şifreyi gir.',
    yukle: async (sifre) => {
      // Devam eden oyun varsa sunucuya gitmeden açabilmek için yine de şifreyi doğrula
      return api('oyunKisiler', { sifre });
    },
    goster: (veri, sifre) => {
      const d = depo.al(OYUN_ANAHTAR, null);
      if (d && d.asama) return oyunEkrani(sifre, d, veri.kisiler);
      kurulumEkrani(sifre, veri.kisiler);
    }
  });
}

function yeniDurum(adA, adB, havuz) {
  return {
    asama: 'oyun',
    takimlar: [{ ad: adA, kisiler: [] }, { ad: adB, kisiler: [] }],
    havuz,
    aktif: null,
    teklif: 1,
    gecmis: [],
    sonuc: null
  };
}

function kurulumEkrani(sifre, kisiler) {
  const adA = el('input', { value: 'A Takımı', maxLength: 24 });
  const adB = el('input', { value: 'B Takımı', maxLength: 24 });
  const yeterli = kisiler.length >= KISI * 2;
  ekran(
    el('div', { class: 'ust' }, el('h1', { text: 'Oyun Kur' }), el('span', { class: 'rozet', text: `${kisiler.length} kişi` })),
    el('div', { class: 'kart' },
      el('p', { class: 'soluk', text: `Her takımın ${BUTCE} TL bütçesi var ve açık artırmayla ${KISI} kişi alıyor. En yüksek toplam puanı toplayan takım kazanır. Kimin kaç puan olduğu görünmez.` }),
      el('div', { class: 'alan' }, el('label', { text: '1. takımın adı' }), adA),
      el('div', { class: 'alan' }, el('label', { text: '2. takımın adı' }), adB),
      !yeterli ? el('div', { class: 'bant uyari', text: `Oyun için listede en az ${KISI * 2} kişi olmalı. Tabloya kişi ekleyip sayfayı yenile.` }) : null,
      el('button', {
        class: 'tam', text: 'Oyunu başlat', disabled: !yeterli,
        onclick: () => {
          const d = yeniDurum(adA.value.trim() || 'A Takımı', adB.value.trim() || 'B Takımı', kisiler);
          depo.koy(OYUN_ANAHTAR, d);
          oyunEkrani(sifre, d, kisiler);
        }
      })
    ),
    el('p', { class: 'soluk', style: 'text-align:center' }, el('a', { href: '#/admin', text: 'Admin paneli', style: 'color:var(--soluk)' }))
  );
}

function harcanan(t) { return t.kisiler.reduce((s, k) => s + k.fiyat, 0); }
function kalanPara(t) { return BUTCE - harcanan(t); }
function bosYer(t) { return KISI - t.kisiler.length; }
// Takım o anki parasının tamamını tek kişiye verebilir
function enFazlaTeklif(t) { return bosYer(t) <= 0 ? 0 : kalanPara(t); }
// Parası bitmiş ama boş yeri olan takım kalan kişileri 0 TL'ye alır
function parasiBitti(t) { return bosYer(t) > 0 && kalanPara(t) <= 0; }

function oyunEkrani(sifre, d, guncelKisiler) {
  const kaydet = () => depo.koy(OYUN_ANAHTAR, d);
  const yenidenCiz = () => { kaydet(); oyunEkrani(sifre, d, guncelKisiler); };

  // Tabloya sonradan eklenen kişileri havuza kat
  if (guncelKisiler) {
    guncelKisiler.forEach(k => { if (!d.havuz.includes(k)) d.havuz.push(k); });
  }

  if (d.asama === 'sonuc') return sonucEkrani(sifre, d);

  const [A, B] = d.takimlar;
  const satilan = new Set([...A.kisiler, ...B.kisiler].map(k => k.isim));
  const musait = d.havuz.filter(k => !satilan.has(k));
  const bitti = bosYer(A) === 0 && bosYer(B) === 0;
  ayrilUyarisi = () => d.gecmis.length > 0;

  function takimKarti(t, harf) {
    const yerler = [];
    for (let i = 0; i < KISI; i++) {
      const k = t.kisiler[i];
      yerler.push(k
        ? el('li', null, el('span', { text: k.isim }), el('span', { text: k.fiyat + ' TL' }))
        : el('li', { class: 'bos' }, el('span', { text: 'Boş' })));
    }
    return el('div', { class: 'takim ' + harf },
      el('div', { class: 'takim-ad', text: t.ad }),
      el('div', { class: 'butce' }, kalanPara(t) + ' TL ', el('small', { text: 'kaldı' })),
      el('ul', { class: 'yerler' }, yerler)
    );
  }

  let orta;
  if (bitti) {
    const btn = el('button', {
      class: 'tam', text: 'Sonucu göster 🏆',
      onclick: async () => {
        btn.disabled = true; btn.textContent = 'Hesaplanıyor…';
        try {
          const r = await api('oyunSonuc', { sifre, takimA: A.kisiler.map(k => k.isim), takimB: B.kisiler.map(k => k.isim) });
          d.sonuc = { a: r.puanA, b: r.puanB };
          d.asama = 'sonuc';
          d.animasyon = true;
          yenidenCiz();
        } catch (e) {
          toast(e.message); btn.disabled = false; btn.textContent = 'Sonucu göster 🏆';
        }
      }
    });
    orta = el('div', { class: 'kart', style: 'text-align:center' },
      el('h2', { text: 'Takımlar tamamlandı!' }),
      el('p', { class: 'soluk', text: 'Hazır olduğunda sonucu açıkla.' }),
      btn);
  } else if (!d.aktif) {
    const sec = el('select', null,
      el('option', { value: '', text: `— Kişi seç (${musait.length} kişi) —` }),
      musait.map(k => el('option', { value: k, text: k })));
    sec.addEventListener('change', () => { if (sec.value) { d.aktif = sec.value; d.teklif = 1; yenidenCiz(); } });
    orta = el('div', { class: 'kart' },
      el('h2', { text: 'Sıradaki kişi' }),
      musait.length === 0
        ? el('div', { class: 'bant uyari', text: 'Satılacak kişi kalmadı. Tabloya kişi ekleyip sayfayı yenileyin ya da son satışları geri alın.' })
        : [el('div', { class: 'alan' }, sec),
          el('button', {
            class: 'tam ikincil', text: '🎲 Rastgele seç',
            onclick: () => { d.aktif = musait[Math.floor(Math.random() * musait.length)]; d.teklif = 1; yenidenCiz(); }
          })]
    );
  } else {
    const maxA = enFazlaTeklif(A), maxB = enFazlaTeklif(B);
    const ust = Math.max(maxA, maxB, 1);
    d.teklif = Math.min(Math.max(1, d.teklif), ust);
    const deger = el('div', { class: 'deger', text: d.teklif });
    const ayarla = (n) => { d.teklif = Math.min(Math.max(1, n), ust); kaydet(); oyunEkrani(sifre, d); };
    const alBtn = (t, harf, max) => {
      const bedava = parasiBitti(t);
      return el('button', {
        class: harf, disabled: bosYer(t) === 0 || (!bedava && d.teklif > max),
        onclick: () => {
          const fiyat = bedava ? 0 : d.teklif;
          t.kisiler.push({ isim: d.aktif, fiyat });
          d.gecmis.push({ takim: harf === 'a' ? 0 : 1 });
          toast(`${d.aktif} → ${t.ad} (${fiyat} TL)`);
          d.aktif = null; d.teklif = 1;
          yenidenCiz();
        }
      }, `${t.ad} aldı`, el('small', {
        text: bosYer(t) === 0 ? 'takım dolu' : bedava ? 'parası bitti · 0 TL' : `en fazla ${max} TL`
      }));
    };

    orta = el('div', { class: 'kart artirma' },
      el('div', { class: 'soluk', style: 'text-align:center', text: 'Açık artırmada' }),
      el('div', { class: 'aktif-ad', text: d.aktif }),
      el('div', { class: 'stepper' },
        el('button', { class: 'ikincil', text: '−', 'aria-label': 'Azalt', onclick: () => ayarla(d.teklif - 1) }),
        el('div', null, deger, el('div', { class: 'soluk', style: 'text-align:center;margin-top:-6px', text: 'TL' })),
        el('button', { class: 'ikincil', text: '+', 'aria-label': 'Artır', onclick: () => ayarla(d.teklif + 1) })),
      el('div', { class: 'hizli' }, [1, 2, 3, 5, 10, 15, 20].filter(n => n <= ust).map(n =>
        el('button', { class: 'ikincil', text: n + ' TL', onclick: () => ayarla(n) }))),
      el('div', { class: 'al-butonlar' }, alBtn(A, 'a', maxA), alBtn(B, 'b', maxB)),
      el('button', { class: 'ikincil tam', style: 'margin-top:8px', text: 'Vazgeç (başka kişi seç)', onclick: () => { d.aktif = null; yenidenCiz(); } })
    );
  }

  ekran(
    el('div', { class: 'ust' },
      el('h1', { text: 'Açık Artırma' }),
      el('span', { class: 'rozet', text: `${A.kisiler.length + B.kisiler.length}/${KISI * 2} satıldı` })),
    el('div', { class: 'takimlar' }, takimKarti(A, 'a'), takimKarti(B, 'b')),
    orta,
    el('div', { class: 'satir', style: 'margin-top:8px' },
      el('button', {
        class: 'ikincil', text: '↶ Son satışı geri al', disabled: d.gecmis.length === 0,
        onclick: () => {
          const son = d.gecmis.pop();
          const k = d.takimlar[son.takim].kisiler.pop();
          d.aktif = k.isim; d.teklif = k.fiyat;
          toast('Geri alındı: ' + k.isim);
          yenidenCiz();
        }
      }),
      el('button', {
        class: 'tehlike', text: 'Oyunu sıfırla',
        onclick: () => {
          if (!confirm('Oyun sıfırlansın mı? Tüm satışlar silinir.')) return;
          depo.sil(OYUN_ANAHTAR);
          ayrilUyarisi = null;
          oyunAc();
        }
      })
    )
  );
}

function sonucEkrani(sifre, d) {
  ayrilUyarisi = null;
  const [A, B] = d.takimlar;
  const { a, b } = d.sonuc;
  const fmt = (x) => x.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
  const sayiA = el('div', { class: 'sayi', text: d.animasyon ? '0' : fmt(a) });
  const sayiB = el('div', { class: 'sayi', text: d.animasyon ? '0' : fmt(b) });
  const kazananYazi = el('div', { class: 'kazanan-yazi' });

  const kart = (t, harf, sayi) => el('div', { class: 'sonuc-takim ' + harf },
    el('div', { class: 'ad', text: t.ad }), sayi, el('div', { class: 'soluk', text: 'toplam puan' }),
    el('ul', null, t.kisiler.map(k => el('li', null, el('span', { text: k.isim }), el('span', { text: k.fiyat + ' TL' })))));
  const kartA = kart(A, 'a', sayiA), kartB = kart(B, 'b', sayiB);

  function kazananiGoster() {
    if (a > b) { kazananYazi.textContent = '🏆 ' + A.ad + ' kazandı!'; kartA.classList.add('kazanan'); }
    else if (b > a) { kazananYazi.textContent = '🏆 ' + B.ad + ' kazandı!'; kartB.classList.add('kazanan'); }
    else kazananYazi.textContent = '🤝 Berabere!';
  }

  ekran(el('div', { class: 'sonuc' },
    el('h1', { text: 'Sonuç' }),
    el('div', { class: 'sonuc-takimlar' }, kartA, kartB),
    kazananYazi,
    el('button', {
      class: 'tam', text: 'Yeni oyun',
      onclick: () => { if (!confirm('Yeni oyun başlatılsın mı?')) return; depo.sil(OYUN_ANAHTAR); oyunAc(); }
    })
  ));

  if (d.animasyon) {
    d.animasyon = false;
    depo.koy(OYUN_ANAHTAR, d);
    const sure = 2200, bas = performance.now();
    const adim = (simdi) => {
      const t = Math.min(1, (simdi - bas) / sure);
      const e = 1 - Math.pow(1 - t, 3);
      sayiA.textContent = fmt(a * e);
      sayiB.textContent = fmt(b * e);
      if (t < 1) requestAnimationFrame(adim); else kazananiGoster();
    };
    requestAnimationFrame(adim);
  } else {
    kazananiGoster();
  }
}

rota();
