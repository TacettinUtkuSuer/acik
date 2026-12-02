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
  document.body.dataset.mod = '';
  tamAdGizle();
  $app.replaceChildren(...cocuklar.flat().filter(c => c !== null && c !== undefined && c !== false));
  window.scrollTo(0, 0);
}

/* ---- Oyun ekranı yardımcıları ---- */
function oyunModu() { document.body.dataset.mod = 'oyun'; }

function tamAdGizle() {
  const i = document.getElementById('tamad');
  if (i) i.classList.remove('goster');
}
/** Basılı tutulduğu sürece köşede küçük yazıyla tam adı gösterir; bırakınca gizler. */
function basiliTut(hedef, isim) {
  hedef.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    const i = document.getElementById('tamad');
    if (!i) return;
    i.textContent = isim;
    i.classList.add('goster');
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => hedef.addEventListener(ev, tamAdGizle));
  hedef.addEventListener('contextmenu', e => e.preventDefault());
  hedef.classList.add('basili-tut');
  return hedef;
}
window.addEventListener('blur', tamAdGizle);

function tamEkranBtn() {
  const kok = document.documentElement;
  if (!kok.requestFullscreen) return null;
  return el('button', {
    class: 'ikincil kucuk tam-ekran', type: 'button', title: 'Tam ekran',
    text: document.fullscreenElement ? '⤡ Küçült' : '⛶ Tam ekran',
    onclick: () => { if (document.fullscreenElement) document.exitFullscreen(); else kok.requestFullscreen().catch(() => {}); }
  });
}
document.addEventListener('fullscreenchange', () => {
  document.querySelectorAll('.tam-ekran').forEach(b => { b.textContent = document.fullscreenElement ? '⤡ Küçült' : '⛶ Tam ekran'; });
});

// PC klavye kısayolları (sadece oyun ekranında)
document.addEventListener('keydown', (e) => {
  if (document.body.dataset.mod !== 'oyun') return;
  if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName || '')) return;
  const k = (e.key || '').toLowerCase();
  let secici = null;
  if ((e.ctrlKey || e.metaKey) && k === 'z') secici = '[data-kisa=geri]';
  else if (e.ctrlKey || e.metaKey || e.altKey) return;
  else if (k === 'arrowup' || k === '+') secici = '[aria-label=Artır]';
  else if (k === 'arrowdown' || k === '-') secici = '[aria-label=Azalt]';
  else if (k === 'a') secici = '.al-butonlar .a';
  else if (k === 'b') secici = '.al-butonlar .b';
  else if (k === 'r') secici = '[data-kisa=rastgele]';
  if (!secici) return;
  const b = document.querySelector(secici);
  if (b && !b.disabled) { e.preventDefault(); b.click(); }
});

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
    oyunDisiKarti(sifre, veri, yenile),
    istatistikKarti(veri.istatistik),
    el('div', { class: 'kart' },
      el('div', { class: 'anahtar', style: 'margin-bottom:4px' },
        el('h2', { text: `Linkler (${verenSayisi}/${veri.linkler.length} oy verdi)`, style: 'margin:0' }),
        el('button', { class: 'ikincil kucuk', text: 'Yenile', onclick: yenile })),
      veri.linkler.length ? linkSatirlari : el('p', { class: 'soluk', text: 'Henüz link oluşturulmadı.' })
    ),
    el('p', { class: 'soluk', text: `Listede ${veri.kisiler.length} kişi var. Yeni kişiyi tablonun A sütununun sonuna eklemen yeterli.` })
  );
}

/* ---- Admin: oyun dışı kişiler ---- */
function oyunDisiKarti(sifre, veri, yenile) {
  const kisiler = [...new Set(veri.kisiler)];
  const enAz = veri.oyundaEnAz || 10;
  const kayitli = new Set(veri.oyunDisi || []);
  const secili = new Set(kayitli);
  const sayac = el('div', { class: 'soluk' });
  const kaydetBtn = el('button', { class: 'tam', text: 'Kaydet', style: 'margin-top:12px' });
  const kutular = [];

  const satirlar = kisiler.map(isim => {
    const kutu = el('input', {
      type: 'checkbox', checked: secili.has(isim),
      onchange: () => { if (kutu.checked) secili.add(isim); else secili.delete(isim); guncelle(); }
    });
    kutular.push({ isim, kutu });
    return el('label', { class: 'disi-satir', 'data-ad': isim.toLocaleLowerCase('tr') }, kutu, el('span', { text: isim }));
  });

  function guncelle() {
    const oyunda = kisiler.length - secili.size;
    sayac.textContent = `Oyunda ${oyunda} kişi · Oyun dışı ${secili.size} kişi`;
    kutular.forEach(({ isim, kutu }) => {
      kutu.disabled = !secili.has(isim) && oyunda <= enAz;
      kutu.parentElement.classList.toggle('kapali', kutu.disabled);
    });
    const degisti = secili.size !== kayitli.size || [...secili].some(x => !kayitli.has(x));
    kaydetBtn.disabled = !degisti;
  }

  kaydetBtn.addEventListener('click', async () => {
    kaydetBtn.disabled = true; kaydetBtn.textContent = 'Kaydediliyor…';
    try {
      await api('oyunDisiKaydet', { sifre, isimler: [...secili] }, 0);
      toast('Oyun dışı liste kaydedildi');
      yenile();
    } catch (e) {
      toast(e.message);
      kaydetBtn.textContent = 'Kaydet';
      guncelle();
    }
  });

  let arama = null;
  if (kisiler.length > 12) {
    arama = el('div', { class: 'alan', style: 'margin:8px 0' }, el('input', {
      type: 'search', placeholder: 'İsim ara…',
      oninput: (e) => {
        const q = e.target.value.trim().toLocaleLowerCase('tr');
        satirlar.forEach(s => { s.style.display = !q || s.dataset.ad.includes(q) ? '' : 'none'; });
      }
    }));
  }

  guncelle();
  return el('div', { class: 'kart' },
    el('h2', { text: 'Oyun dışı kişiler', style: 'margin-bottom:2px' }),
    el('p', { class: 'soluk', text: `İşaretlediğin kişiler oyunda listeye gelmez. Değişiklik bir sonraki "Oyunu başlat"ta geçerli olur. Oyunda en az ${enAz} kişi kalmalı.` }),
    kisiler.length < enAz ? el('div', { class: 'bant uyari', text: `Listede ${enAz} kişiden az kişi var, kimse çıkarılamaz.` }) : null,
    sayac,
    arama,
    el('div', { class: 'disi-liste' }, satirlar),
    kaydetBtn
  );
}

/* ---- Admin: toplu istatistik (kişi puanı göstermez) ---- */
function istatistikKarti(ist) {
  if (!ist) return null;
  const fmt = (x) => x === null || x === undefined ? null : x.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const ortYazi = (g) => g.kisi === 0 ? '—' : fmt(g.ortalama) || `gizli (en az ${ist.esik} kişi)`;
  const satir = (renk, ad, kisi, ort) => el('tr', null,
    el('td', null, renk ? el('span', { class: 'renk-nokta ' + renk }) : null, ad),
    el('td', { text: kisi }), el('td', { text: ort }));

  const tablo = el('table', { class: 'ist-tablo' },
    el('thead', null, el('tr', null, el('th', { text: 'Grup' }), el('th', { text: 'Kişi' }), el('th', { text: 'Ortalama' }))),
    el('tbody', null,
      satir('tum', 'Tüm liste', ist.tum.kisi, ortYazi(ist.tum)),
      satir('oyunda', 'Oyunda kalanlar', ist.oyunda.kisi, ortYazi(ist.oyunda)),
      satir('disi', 'Oyun dışı', ist.disi.kisi, ortYazi(ist.disi)),
      satir(null, 'Hiç oy almamış', ist.oyAlmamis, '—')));

  return el('div', { class: 'kart' },
    el('h2', { text: 'İstatistik' }),
    tablo,
    canEgrisi(ist),
    el('p', { class: 'soluk', style: 'margin:8px 0 0;font-size:.82rem', text: `Kişi puanları gösterilmez. Ortalamalar 0,5'e yuvarlanır; bir grubun ortalaması en az ${ist.esik} oylanmış kişi varsa görünür. Grafik, tüm listenin ortalama ve yayılımından çizilen çan eğrisidir.` })
  );
}

function canEgrisi(ist) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
  const W = 320, H = 150, sol = 16, sag = 304, ust = 14, alt = 122;
  const x = (v) => sol + (v - 1) / 9 * (sag - sol);
  const kok = svg('svg', { viewBox: `0 0 ${W} ${H}`, class: 'can', role: 'img', 'aria-label': 'Puan dağılımı çan eğrisi' });

  const m = ist.tum.ortalama, s = ist.tum.sapma;
  if (m === null) {
    const t = svg('text', { x: W / 2, y: H / 2, 'text-anchor': 'middle', class: 'can-yazi' });
    t.textContent = 'Grafik için yeterli oy yok';
    kok.append(t);
    return kok;
  }
  // Eksen ve etiketler
  kok.append(svg('line', { x1: sol, x2: sag, y1: alt, y2: alt, class: 'can-eksen' }));
  for (let v = 1; v <= 10; v++) {
    const t = svg('text', { x: x(v), y: alt + 16, 'text-anchor': 'middle', class: 'can-yazi' });
    t.textContent = v;
    kok.append(t);
  }
  // Eğri
  const y = (v) => alt - (alt - ust) * Math.exp(-((v - m) ** 2) / (2 * s * s));
  let d = `M ${x(1)} ${alt}`;
  for (let i = 0; i <= 90; i++) { const v = 1 + i / 10; d += ` L ${x(v).toFixed(1)} ${y(v).toFixed(1)}`; }
  d += ` L ${x(10)} ${alt} Z`;
  kok.append(svg('path', { d, class: 'can-alan' }));
  // Ortalama çizgileri
  [['tum', ist.tum.ortalama], ['oyunda', ist.oyunda.ortalama], ['disi', ist.disi.kisi ? ist.disi.ortalama : null]].forEach(([sinif, v]) => {
    if (v === null || v === undefined) return;
    kok.append(svg('line', { x1: x(v), x2: x(v), y1: ust - 6, y2: alt, class: 'can-cizgi ' + sinif }));
  });
  return kok;
}

/* ================== OYUN ================== */
const OYUN_ANAHTAR = 'oyun_durum';
const SONUC_CARPAN = 2;
const JOKER_EN_AZ = 5; // Joker en az bu kadara mal olur

/* ---- Rastgelelik: kriptografik, eşit olasılıklı ---- */
function rastgeleSayi(n) {
  if (window.crypto && crypto.getRandomValues) {
    const sinir = Math.floor(0x100000000 / n) * n;
    const a = new Uint32Array(1);
    do { crypto.getRandomValues(a); } while (a[0] >= sinir);
    return a[0] % n;
  }
  return Math.floor(Math.random() * n);
}
function karistir(liste) {
  const a = liste.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = rastgeleSayi(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Kişileri karıştırır; önceki oyunda ilk çıkanlar listenin ilk yarısına düşerse arka yarıya kaydırılır. */
function siraOlustur(havuz) {
  const sira = karistir(havuz);
  const onceki = new Set(depo.al('son_ilkler', []));
  const yari = Math.floor(sira.length / 2);
  for (let i = 0; i < yari; i++) {
    if (!onceki.has(sira[i])) continue;
    for (let deneme = 0; deneme < 10; deneme++) {
      const j = yari + rastgeleSayi(sira.length - yari);
      if (!onceki.has(sira[j])) { [sira[i], sira[j]] = [sira[j], sira[i]]; break; }
    }
  }
  return sira;
}

/* ---- Oyunda soyadlar kısaltılır: "Ahmet Yılmaz" → "Ahmet Y." ---- */
function kisalt(isim, harf) {
  const p = String(isim).trim().split(/\s+/);
  if (p.length < 2) return p[0] || '';
  const soyad = p.pop();
  return p.join(' ') + ' ' + soyad.charAt(0).toLocaleUpperCase('tr') + soyad.slice(1, harf) + (harf < soyad.length ? '.' : '');
}
let kisaAdOnbellek = { anahtar: '', adlar: {} };
/** İsmin oyunda görünen hali. Aynı kısaltmaya düşen isimler ayrışana kadar soyadından daha çok harf gösterilir. */
function kisaAd(isim, havuz) {
  const anahtar = havuz.join('\n');
  if (kisaAdOnbellek.anahtar !== anahtar) {
    const ayni = (x, y, h) => kisalt(x, h).toLocaleLowerCase('tr') === kisalt(y, h).toLocaleLowerCase('tr');
    const adlar = {};
    havuz.forEach(n => {
      const soyadUzunluk = (String(n).trim().split(/\s+/).pop() || '').length;
      let h = 1;
      while (h < soyadUzunluk && havuz.some(m => m !== n && ayni(m, n, h))) h++;
      adlar[n] = kisalt(n, h);
    });
    kisaAdOnbellek = { anahtar, adlar };
  }
  return kisaAdOnbellek.adlar[isim] || kisalt(isim, 1);
}

function oyunAc() {
  sifreliAc({
    anahtar: 'sifre_oyun',
    baslik: '20 TL Bütçe',
    aciklama: 'Açık artırma oyununu kurmak için şifreyi gir.',
    yukle: (sifre) => api('oyunKisiler', { sifre }),
    goster: (veri, sifre) => {
      const d = depo.al(OYUN_ANAHTAR, null);
      if (d && d.asama) return oyunEkrani(sifre, d, veri.kisiler);
      kurulumEkrani(sifre, veri.kisiler, veri.disiSayisi);
    }
  });
}

function yeniDurum(adA, adB, havuz) {
  return {
    asama: 'oyun',
    takimlar: [{ ad: adA, kisiler: [], joker: false, pas: false }, { ad: adB, kisiler: [], joker: false, pas: false }],
    havuz,
    sira: siraOlustur(havuz),
    ilkler: [],
    aktif: null,
    teklif: 1,
    gecmis: [],
    sonuc: null
  };
}

function kurulumEkrani(sifre, kisiler, disiSayisi) {
  const adA = el('input', { value: 'A Takımı', maxLength: 24 });
  const adB = el('input', { value: 'B Takımı', maxLength: 24 });
  const yeterli = kisiler.length >= KISI * 2;
  ekran(
    el('div', { class: 'ust' }, el('h1', { text: 'Oyun Kur' }), el('span', { class: 'rozet', text: `${kisiler.length} kişi` + (disiSayisi ? ` · ${disiSayisi} oyun dışı` : '') })),
    el('div', { class: 'kart' },
      el('p', { class: 'soluk', text: `Her takımın ${BUTCE} TL bütçesi var ve açık artırmayla ${KISI} kişi alıyor. Her takımın 1 pas hakkı (açık artırmadaki kişiyi geçip rastgele yeni birini çekmek) ve 1 joker hakkı var: karşı takımın son teklifiyle eşleşip kişiyi aynı fiyata alır (en az ${JOKER_EN_AZ} TL). En yüksek toplam puanı toplayan takım kazanır. Kimin kaç puan olduğu görünmez.` }),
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

function titret(desen) { try { if (navigator.vibrate) navigator.vibrate(desen); } catch (e) { /* yok say */ } }

function flas(yazi) {
  const f = el('div', { class: 'flas' }, el('span', { text: yazi }));
  document.body.append(f);
  titret([60, 40, 120]);
  setTimeout(() => f.remove(), 1200);
}

function oyunEkrani(sifre, d, guncelKisiler) {
  const kaydet = () => depo.koy(OYUN_ANAHTAR, d);
  const yenidenCiz = () => { kaydet(); oyunEkrani(sifre, d, guncelKisiler); };

  // Eski kayıtlarla uyumluluk
  if (!d.sira) d.sira = siraOlustur(d.havuz);
  if (!d.ilkler) d.ilkler = [];

  // Tabloya sonradan eklenen kişileri havuza ve sıraya rastgele bir yere kat
  if (guncelKisiler) {
    guncelKisiler.forEach(k => {
      if (d.havuz.includes(k)) return;
      d.havuz.push(k);
      d.sira.splice(rastgeleSayi(d.sira.length + 1), 0, k);
    });
  }

  if (d.asama === 'sonuc') return sonucEkrani(sifre, d);

  const ad = (x) => kisaAd(x, d.havuz);
  const [A, B] = d.takimlar;
  const satilan = new Set([...A.kisiler, ...B.kisiler].map(k => k.isim));
  const musait = d.havuz.filter(k => !satilan.has(k));
  const bitti = bosYer(A) === 0 && bosYer(B) === 0;
  ayrilUyarisi = () => d.gecmis.length > 0;

  function kisiSec(isim) {
    d.aktif = isim; d.teklif = 1;
    if (d.ilkler.length < KISI && !d.ilkler.includes(isim)) {
      d.ilkler.push(isim);
      depo.koy('son_ilkler', d.ilkler);
    }
    yenidenCiz();
  }

  // Pas: açık artırmadaki kişi sıranın sonuna gider, sıradan rastgele yeni biri gelir
  function pasGec(t) {
    const onceki = d.aktif;
    const i = d.sira.indexOf(onceki);
    if (i !== -1) { d.sira.splice(i, 1); d.sira.push(onceki); }
    const yeni = d.sira.find(k => !satilan.has(k) && k !== onceki);
    t.pas = true;
    d.gecmis.push({ tip: 'pas', takim: d.takimlar.indexOf(t), onceki, teklif: d.teklif });
    toast(`${t.ad} pas geçti`);
    flas('⏭ PAS!');
    kisiSec(yeni);
  }

  function satinAl(t, fiyat, joker) {
    t.kisiler.push({ isim: d.aktif, fiyat, joker: !!joker });
    if (joker) t.joker = true;
    d.gecmis.push({ takim: d.takimlar.indexOf(t), joker: !!joker });
    d.aktif = null; d.teklif = 1;
  }

  function takimKarti(t, harf) {
    const yerler = [];
    for (let i = 0; i < KISI; i++) {
      const k = t.kisiler[i];
      yerler.push(k
        ? basiliTut(el('li', null, el('span', { text: ad(k.isim) }), el('span', { text: (k.joker ? '🃏 ' : '') + k.fiyat + ' TL' })), k.isim)
        : el('li', { class: 'bos' }, el('span', { text: 'Boş' })));
    }
    return el('div', { class: 'takim ' + harf },
      el('div', { class: 'takim-ad', text: t.ad }),
      el('div', { class: 'butce' }, kalanPara(t) + ' TL ', el('small', { text: 'kaldı' })),
      el('div', { class: 'joker-durum' + (t.joker ? ' kullanildi' : ''), text: t.joker ? '🃏 Joker kullanıldı' : '🃏 Joker hazır' }),
      el('div', { class: 'joker-durum pas' + (t.pas ? ' kullanildi' : ''), text: t.pas ? '⏭ Pas kullanıldı' : '⏭ Pas hazır' }),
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
      el('option', { value: '', text: `— Listeden seç (${musait.length} kişi) —` }),
      musait.slice().sort((x, y) => ad(x).localeCompare(ad(y), 'tr')).map(k => el('option', { value: k, text: ad(k) })));
    sec.addEventListener('change', () => { if (sec.value) kisiSec(sec.value); });
    orta = el('div', { class: 'kart' },
      el('h2', { text: 'Sıradaki kişi' }),
      musait.length === 0
        ? el('div', { class: 'bant uyari', text: 'Satılacak kişi kalmadı. Tabloya kişi ekleyip sayfayı yenileyin ya da son satışları geri alın.' })
        : [el('button', {
            class: 'tam', text: '🎲 Rastgele çek', style: 'margin-bottom:10px', 'data-kisa': 'rastgele',
            onclick: () => {
              const siradaki = d.sira.find(k => !satilan.has(k) && musait.includes(k)) || musait[rastgeleSayi(musait.length)];
              kisiSec(siradaki);
            }
          }),
          el('div', { class: 'alan', style: 'margin:0' }, sec)]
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
          toast(`${ad(d.aktif)} → ${t.ad} (${fiyat} TL)`);
          satinAl(t, fiyat, false);
          yenidenCiz();
        }
      }, `${t.ad} aldı`, el('small', {
        text: bosYer(t) === 0 ? 'takım dolu' : bedava ? 'parası bitti · 0 TL' : `en fazla ${max} TL`
      }));
    };
    // Joker: karşı takımın son teklifiyle (ekrandaki teklif) eşleşip kişiyi aynı fiyata alır.
    // Jokeri kullanan takımın o kadar parası olmalı; para onun bütçesinden düşer.
    // Teklif JOKER_EN_AZ'ın altındaysa joker yine JOKER_EN_AZ TL'ye mal olur.
    const jokerFiyati = Math.max(d.teklif, JOKER_EN_AZ);
    const jokerBtn = (t, harf) => {
      const rakip = d.takimlar[harf === 'a' ? 1 : 0];
      const yetmez = kalanPara(t) < jokerFiyati;
      const alt = t.joker ? 'kullanıldı' : bosYer(t) === 0 ? 'takım dolu' : yetmez ? `${jokerFiyati} TL için para yetmiyor` : `${jokerFiyati} TL'ye al`;
      return el('button', {
        class: 'joker ' + harf, disabled: t.joker || bosYer(t) === 0 || yetmez,
        onclick: () => {
          const fiyat = jokerFiyati, isim = d.aktif;
          const not = d.teklif < JOKER_EN_AZ ? ` (joker en az ${JOKER_EN_AZ} TL)` : '';
          if (!confirm(`${rakip.ad} ${d.teklif} TL dedi.\n${t.ad} jokerini kullanıp ${ad(isim)} kişisini ${fiyat} TL'ye${not} alsın mı?`)) return;
          satinAl(t, fiyat, true);
          yenidenCiz();
          flas('🃏 JOKER!');
          toast(`${ad(isim)} → ${t.ad} (joker, ${fiyat} TL)`);
        }
      }, `🃏 ${t.ad} jokeri`, el('small', { text: alt }));
    };

    const pasBtn = (t) => el('button', {
      disabled: t.pas || musait.length < 2,
      onclick: () => {
        if (!confirm(`${t.ad} pas hakkını kullanıp ${ad(d.aktif)} yerine rastgele yeni birini çeksin mi?`)) return;
        pasGec(t);
      }
    }, `⏭ ${t.ad} pası`, el('small', { text: t.pas ? 'kullanıldı' : musait.length < 2 ? 'başka kişi yok' : 'yeni kişi çek' }));

    orta = el('div', { class: 'kart artirma' },
      el('div', { class: 'soluk', style: 'text-align:center', text: 'Açık artırmada' }),
      basiliTut(el('button', { class: 'goz', type: 'button', title: 'Basılı tut: tam ad', 'aria-label': 'Tam adı görmek için basılı tut', text: '👁' }), d.aktif),
      el('div', { class: 'aktif-ad', text: ad(d.aktif) }),
      el('div', { class: 'stepper' },
        el('button', { class: 'ikincil', text: '−', 'aria-label': 'Azalt', onclick: () => ayarla(d.teklif - 1) }),
        el('div', null, deger, el('div', { class: 'soluk', style: 'text-align:center;margin-top:-6px', text: 'TL' })),
        el('button', { class: 'ikincil', text: '+', 'aria-label': 'Artır', onclick: () => ayarla(d.teklif + 1) })),
      el('div', { class: 'hizli' }, [1, 2, 3, 5, 10, 15, 20].filter(n => n <= ust).map(n =>
        el('button', { class: 'ikincil', text: n + ' TL', onclick: () => ayarla(n) }))),
      el('div', { class: 'al-butonlar' }, alBtn(A, 'a', maxA), alBtn(B, 'b', maxB)),
      el('div', { class: 'joker-butonlar' }, jokerBtn(A, 'a'), jokerBtn(B, 'b')),
      el('div', { class: 'joker-butonlar pas-butonlar' }, pasBtn(A), pasBtn(B)),
      el('button', {
        class: 'ikincil tam', style: 'margin-top:8px', text: 'Vazgeç (sıranın sonuna at)',
        onclick: () => {
          const i = d.sira.indexOf(d.aktif);
          if (i !== -1) { d.sira.splice(i, 1); d.sira.push(d.aktif); }
          d.aktif = null; yenidenCiz();
        }
      })
    );
  }

  ekran(
    el('div', { class: 'ust' },
      el('h1', { text: 'Açık Artırma' }),
      el('div', { class: 'ust-sag' },
        tamEkranBtn(),
        el('span', { class: 'rozet', text: `${A.kisiler.length + B.kisiler.length}/${KISI * 2} satıldı` }))),
    el('div', { class: 'oyun-izgara' }, takimKarti(A, 'a'), orta, takimKarti(B, 'b')),
    el('div', { class: 'satir oyun-alt', style: 'margin-top:8px' },
      el('button', {
        class: 'ikincil', text: '↶ Son işlemi geri al', disabled: d.gecmis.length === 0, 'data-kisa': 'geri',
        onclick: () => {
          const son = d.gecmis.pop();
          const t = d.takimlar[son.takim];
          if (son.tip === 'pas') {
            t.pas = false;
            d.aktif = son.onceki; d.teklif = son.teklif || 1;
            toast('Pas geri alındı: ' + ad(son.onceki));
            return yenidenCiz();
          }
          const k = t.kisiler.pop();
          if (son.joker) t.joker = false;
          d.aktif = k.isim; d.teklif = Math.max(1, k.fiyat);
          toast('Geri alındı: ' + ad(k.isim));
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
    ),
    el('div', { class: 'kisayol-ipucu', text: 'Kısayollar: R rastgele çek · ↑ ↓ teklif · A / B aldı · Ctrl+Z geri al · 👁 basılı tut: tam ad' })
  );
  oyunModu();
}

/* ================== SONUÇ ================== */
function konfeti(renkler) {
  const c = el('canvas', { id: 'konfeti' });
  document.body.append(c);
  const ctx = c.getContext('2d');
  const oran = window.devicePixelRatio || 1;
  const W = c.width = innerWidth * oran, H = c.height = innerHeight * oran;
  const parcalar = Array.from({ length: 180 }, () => ({
    x: W / 2 + (Math.random() - .5) * W * .3, y: H * .45,
    vx: (Math.random() - .5) * 26 * oran, vy: (-Math.random() * 26 - 8) * oran,
    w: (6 + Math.random() * 6) * oran, h: (10 + Math.random() * 8) * oran,
    a: Math.random() * Math.PI, va: (Math.random() - .5) * .4,
    renk: renkler[Math.floor(Math.random() * renkler.length)]
  }));
  const bas = performance.now();
  (function ciz(simdi) {
    const gecen = simdi - bas;
    ctx.clearRect(0, 0, W, H);
    parcalar.forEach(p => {
      p.vy += .55 * oran; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.a += p.va;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a);
      ctx.globalAlpha = Math.max(0, 1 - gecen / 4200);
      ctx.fillStyle = p.renk; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.a * 2)));
      ctx.restore();
    });
    if (gecen < 4200) requestAnimationFrame(ciz); else c.remove();
  })(bas);
}

function sonucEkrani(sifre, d, tekrarIzle) {
  ayrilUyarisi = null;
  document.getElementById('toast').classList.remove('goster');
  const ad = (x) => kisaAd(x, d.havuz);
  const [A, B] = d.takimlar;
  const a = d.sonuc.a * SONUC_CARPAN, b = d.sonuc.b * SONUC_CARPAN;
  const fmt = (x) => x.toLocaleString('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const azHareket = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const oynat = (d.animasyon || tekrarIzle) && !azHareket;

  // Bar yüksekliği: farkı daha görünür kılmak için düşük değerin altından başlayan ölçek
  const taban = Math.min(a, b) * 0.6, tavan = Math.max(a, b, 0.0001);
  // 0 → taban arası barın ilk %12'si, taban → en yüksek değer arası kalan %88'i
  const yukseklik = (v) => {
    if (v <= 0) return 0;
    if (v < taban) return 12 * v / taban;
    return Math.min(100, 12 + 88 * (v - taban) / Math.max(tavan - taban, 0.0001));
  };

  function sutun(t, harf) {
    const deger = el('div', { class: 'bar-deger', text: oynat ? '0,0' : fmt(harf === 'a' ? a : b) });
    const dolgu = el('div', { class: 'bar-dolgu' });
    const s = el('div', { class: 'bar-sutun ' + harf },
      el('div', { class: 'tac', text: '👑' }),
      deger,
      el('div', { class: 'bar-kap' }, dolgu),
      el('div', { class: 'bar-ad', text: t.ad }));
    return { s, deger, dolgu };
  }
  const sA = sutun(A, 'a'), sB = sutun(B, 'b');
  const geriSayim = el('div', { class: 'geri-sayim' });
  const baslik = el('div', { class: 'sahne-baslik', text: oynat ? 'Puanlar hesaplanıyor…' : 'Sonuç' });
  const kazananYazi = el('div', { class: 'kazanan-yazi' });
  const kadro = (t, harf) => el('div', { class: 'sonuc-takim ' + harf },
    el('div', { class: 'ad', text: t.ad }),
    el('ul', null, t.kisiler.map(k => basiliTut(el('li', null, el('span', { text: ad(k.isim) }), el('span', { text: (k.joker ? '🃏 ' : '') + k.fiyat + ' TL' })), k.isim))));
  const kadrolar = el('div', { class: 'kadrolar' }, kadro(A, 'a'), kadro(B, 'b'));
  const butonlar = el('div', { class: 'sahne-butonlar' },
    el('button', { class: 'ikincil tam', text: '🔁 Tekrar izle', onclick: () => sonucEkrani(sifre, d, true) }),
    el('button', {
      class: 'tam', text: 'Yeni oyun',
      onclick: () => { if (!confirm('Yeni oyun başlatılsın mı?')) return; depo.sil(OYUN_ANAHTAR); oyunAc(); }
    }));
  const sahne = el('div', { class: 'sahne' }, baslik,
    el('div', { class: 'barlar' }, sA.s, sB.s, geriSayim), kazananYazi, kadrolar, butonlar);
  ekran(sahne);
  oyunModu();

  const ayarla = (s, v) => { s.deger.textContent = fmt(v); s.dolgu.style.height = yukseklik(v) + '%'; };

  function finali() {
    sahne.classList.remove('gerilim');
    baslik.textContent = 'Sonuç';
    ayarla(sA, a); ayarla(sB, b);
    if (a !== b) {
      const [kaz, kay, t] = a > b ? [sA, sB, A] : [sB, sA, B];
      kaz.s.classList.add('kazanan'); kay.s.classList.add('kaybeden');
      kazananYazi.textContent = '🏆 ' + t.ad + ' kazandı!';
    } else {
      kazananYazi.textContent = '🤝 Berabere!';
    }
    kazananYazi.classList.add('goster');
    kadrolar.classList.add('goster');
    butonlar.classList.add('goster');
  }

  if (!oynat) return finali();
  if (d.animasyon) { d.animasyon = false; depo.koy(OYUN_ANAHTAR, d); }

  const dusuk = Math.min(a, b), yuksek = Math.max(a, b);
  const SAYIM = 3000, YUKSELIS = 4500, BEKLE = 1500, FINAL = 2200;
  const bas = performance.now();
  let sonSayi = 0, beklemeYazildi = false;
  const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

  (function kare(simdi) {
    if (!sahne.isConnected) return;
    const g = simdi - bas;
    if (g < SAYIM) {
      const n = 3 - Math.floor(g / 1000);
      if (n !== sonSayi) {
        sonSayi = n; titret(40);
        geriSayim.replaceChildren(el('span', { text: n }));
      }
    } else if (g < SAYIM + YUKSELIS) {
      if (sonSayi) { sonSayi = 0; geriSayim.replaceChildren(); baslik.textContent = 'Kafa kafaya…'; }
      const t = (g - SAYIM) / YUKSELIS, e = ease(t);
      // İki bar birbirini geçerek yükselir, sonunda düşük değerde buluşur
      const salinim = 0.06 * Math.sin(t * Math.PI * 7) * (1 - t);
      ayarla(sA, dusuk * e * (1 + salinim));
      ayarla(sB, dusuk * e * (1 - salinim));
    } else if (g < SAYIM + YUKSELIS + BEKLE) {
      if (!beklemeYazildi) {
        beklemeYazildi = true;
        ayarla(sA, dusuk); ayarla(sB, dusuk);
        baslik.textContent = a === b ? 'İnanılmaz…' : 'Ve kazanan…';
        sahne.classList.add('gerilim');
        titret([30, 60, 30, 60, 30]);
      }
    } else if (g < SAYIM + YUKSELIS + BEKLE + FINAL && a !== b) {
      sahne.classList.remove('gerilim');
      const t = (g - SAYIM - YUKSELIS - BEKLE) / FINAL, e = 1 - Math.pow(1 - t, 4);
      const v = dusuk + (yuksek - dusuk) * e;
      ayarla(a > b ? sA : sB, v);
    } else {
      finali();
      titret([100, 50, 200]);
      const css = getComputedStyle(document.documentElement);
      const takimRengi = css.getPropertyValue(a > b ? '--a' : a < b ? '--b' : '--ana').trim();
      konfeti([takimRengi, '#facc15', '#f97316', '#22c55e', '#ffffff']);
      return;
    }
    requestAnimationFrame(kare);
  })(bas);
}

rota();
