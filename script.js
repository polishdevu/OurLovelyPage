import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const SUPABASE_URL = "https://qmqbjtbairhtsmsbmrai.supabase.co";
const SUPABASE_KEY = "sb_publishable_0BkzimGiTmwPKQELgb8TWQ_Ye48J2Uo";
const COSPLAY_BUCKET = "cosplay-images";
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_DIM = 1200;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

const KATEGORIE = {
    gra:     { label: "Gra",     ikona: "i-gamepad", tabela: "items",    db: "Gra",
               placeholder: "Tytuł gry...",              przycisk: "Dodaj grę" },
    film:    { label: "Film",    ikona: "i-film",    tabela: "items",    db: "Do obejrzenia",
               placeholder: "Tytuł filmu albo serialu...", przycisk: "Dodaj film" },
    cosplay: { label: "Cosplay", ikona: "i-shirt",   tabela: "cosplays",
               placeholder: "Jaka postać?",               przycisk: "Dodaj cosplay" },
    todo:    { label: "To-Do",   ikona: "i-todo",    tabela: "items",    db: "To-Do",
               placeholder: "Co trzeba zrobić?",          przycisk: "Dodaj zadanie" },
};

const Z_BAZY = { "Gra": "gra", "Do obejrzenia": "film", "Cosplay": "cosplay", "To-Do": "todo" };

const OSOBY = {
    BK: { imie: "Bartek",   dopelniacz: "Bartka",   ikona: "i-gamepad" },
    WW: { imie: "Wiktoria", dopelniacz: "Wiktorii", ikona: "i-flower"  },
};
const drugaOsoba = (osoba) => (osoba === "BK" ? "WW" : "BK");

let wpisy = [];
let aktywnyFiltr = localStorage.getItem("filtr") || "wszystko";
let nowyId = null;
let nrWczytania = 0;
let maKolumneImageUrl = true;
let wybraneZdjecie = null;
let wybranyPreviewUrl = null;
let celUploadu = null;
let aktywnyLightboxWpis = null;

if (aktywnyFiltr !== "wszystko" && !KATEGORIE[aktywnyFiltr]) aktywnyFiltr = "wszystko";

const modalEl             = document.getElementById("modal");
const modalOverlay        = document.getElementById("modalOverlay");
const navButtons          = document.getElementById("navButtons");
const logoutBtn           = document.getElementById("logoutBtn");
const addForm             = document.getElementById("addForm");
const addBtn              = document.getElementById("addBtn");
const addBtnLabel         = document.getElementById("addBtnLabel");
const nazwaInput          = document.getElementById("nazwaInput");
const dlaKogoEl           = document.getElementById("dlaKogo");
const cosplayUploadEl     = document.getElementById("cosplayUpload");
const cosplayFileInput    = document.getElementById("cosplayFileInput");
const cosplayUploadBtn    = document.getElementById("cosplayUploadBtn");
const cosplayUploadPrev   = document.getElementById("cosplayUploadPreview");
const cosplayUploadImg    = document.getElementById("cosplayUploadImg");
const cosplayUploadIco    = document.getElementById("cosplayUploadIco");
const cosplayUploadTitle  = document.getElementById("cosplayUploadTitle");
const cosplayUploadHint   = document.getElementById("cosplayUploadHint");
const cosplayUploadClear  = document.getElementById("cosplayUploadClear");
const rowFileInput        = document.getElementById("rowFileInput");
const lightboxOverlay     = document.getElementById("lightboxOverlay");
const lightboxEl          = document.getElementById("lightbox");
const lightboxImg         = document.getElementById("lightboxImg");
const lightboxTitle       = document.getElementById("lightboxTitle");
const lightboxMeta        = document.getElementById("lightboxMeta");
const lightboxClose       = document.getElementById("lightboxClose");
const lightboxChangeBtn   = document.getElementById("lightboxChangeBtn");
const lightboxDeleteBtn   = document.getElementById("lightboxDeleteBtn");

const SVG_NS = "http://www.w3.org/2000/svg";

function ikona(id) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "ico");
    svg.setAttribute("aria-hidden", "true");

    const use = document.createElementNS(SVG_NS, "use");
    use.setAttribute("href", `#${id}`);

    svg.appendChild(use);
    return svg;
}

function el(tag, klasa, tekst) {
    const e = document.createElement(tag);
    if (klasa) e.className = klasa;
    if (tekst !== undefined) e.textContent = tekst;
    return e;
}

function zItems(r) {
    return { id: r.id, tabela: "items", osoba: r.osoba, nazwa: r.nazwa,
             kat: Z_BAZY[r.kategoria], prosbaOd: null, created: r.created_at };
}

function zCosplays(r) {
    return { id: r.id, tabela: "cosplays", osoba: r.osoba, nazwa: r.nazwa,
             kat: "cosplay", prosbaOd: r.typ === "prośba" ? r.od_kogo : null,
             imageUrl: r.image_url || null, created: r.created_at };
}

function czyObrazek(file) {
    if (!file) return false;
    if (file.type && file.type.startsWith("image/")) return true;
    return /\.(png|jpe?g|webp|gif|avif|bmp|heic|heif)$/i.test(file.name || "");
}

function formatujRozmiar(bytes) {
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function rozszerzeniePliku(file) {
    const m = (file.name || "").match(/\.([a-z0-9]+)$/i);
    if (m) return m[1].toLowerCase();
    if (file.type === "image/webp") return "webp";
    if (file.type === "image/png")  return "png";
    if (file.type === "image/gif")  return "gif";
    return "jpg";
}

async function przygotujObrazek(file) {
    if (file.type === "image/gif") {
        return { blob: file, ext: "gif", contentType: "image/gif" };
    }

    let bitmap = null;
    try {
        bitmap = await createImageBitmap(file);
        const scale = Math.min(1, MAX_IMAGE_DIM / Math.max(bitmap.width, bitmap.height));
        const w = Math.max(1, Math.round(bitmap.width * scale));
        const h = Math.max(1, Math.round(bitmap.height * scale));

        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(bitmap, 0, 0, w, h);

        const webpBlob = await new Promise(res => canvas.toBlob(res, "image/webp", 0.86));
        if (webpBlob && webpBlob.type === "image/webp") {
            return { blob: webpBlob, ext: "webp", contentType: "image/webp" };
        }

        const jpegBlob = await new Promise(res => canvas.toBlob(res, "image/jpeg", 0.88));
        if (jpegBlob) {
            return { blob: jpegBlob, ext: "jpg", contentType: "image/jpeg" };
        }
    } catch {
        // Fallback to original file if canvas/bitmap decoding is unsupported.
    } finally {
        if (bitmap) bitmap.close();
    }

    return {
        blob: file,
        ext: rozszerzeniePliku(file),
        contentType: file.type || "application/octet-stream",
    };
}

function sciezkaZUrl(url) {
    if (!url) return null;
    const marker = `/storage/v1/object/public/${COSPLAY_BUCKET}/`;
    const idx = url.indexOf(marker);
    if (idx === -1) return null;
    const raw = url.slice(idx + marker.length).split("?")[0];
    try {
        return decodeURIComponent(raw);
    } catch {
        return raw;
    }
}

async function wyslijObrazek(file, prefix = "cosplays") {
    const { blob, ext, contentType } = await przygotujObrazek(file);
    const uid = typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID().slice(0, 8)
        : Math.random().toString(36).slice(2, 10);
    const path = `${prefix}/${Date.now()}-${uid}.${ext}`;

    const { error } = await supabase.storage
        .from(COSPLAY_BUCKET)
        .upload(path, blob, { contentType, cacheControl: "31536000", upsert: false });

    if (error) throw error;

    const { data } = supabase.storage.from(COSPLAY_BUCKET).getPublicUrl(path);
    return { path, publicUrl: data.publicUrl };
}

async function usunObrazekZStorage(url) {
    const path = sciezkaZUrl(url);
    if (!path) return;
    const { error } = await supabase.storage.from(COSPLAY_BUCKET).remove([path]);
    if (error) console.warn("Nie udało się usunąć pliku ze storage:", error);
}

async function wczytaj() {
    const nr = ++nrWczytania;

    let [items, cosplays] = await Promise.all([
        supabase.from("items").select("id, osoba, nazwa, kategoria, created_at"),
        supabase.from("cosplays").select("id, osoba, nazwa, typ, od_kogo, created_at, image_url"),
    ]);

    if (nr !== nrWczytania) return;

    if (cosplays.error && (cosplays.error.code === "42703" || /image_url/i.test(cosplays.error.message || ""))) {
        maKolumneImageUrl = false;
        cosplays = await supabase
            .from("cosplays")
            .select("id, osoba, nazwa, typ, od_kogo, created_at");
        if (nr !== nrWczytania) return;
    } else if (!cosplays.error) {
        maKolumneImageUrl = true;
    }

    if (items.error || cosplays.error) {
        console.error("Błąd wczytywania:", items.error || cosplays.error);
        for (const osoba of Object.keys(OSOBY)) {
            document.getElementById(`lista${osoba}`)
                .replaceChildren(el("p", "blad", "Nie udało się wczytać listy :("));
        }
        return;
    }

    wpisy = [...items.data.map(zItems), ...cosplays.data.map(zCosplays)]
        .filter(w => w.kat)
        .sort((a, b) => new Date(a.created) - new Date(b.created));

    render();
}

function ustawMiniaturkePusta(thumb, w) {
    thumb.classList.add("is-empty");
    thumb.title = "Dodaj zdjęcie";
    thumb.setAttribute("aria-label", `Dodaj zdjęcie dla ${w.nazwa}`);

    const cam = ikona("i-camera");
    cam.setAttribute("class", "ico cosplay-thumb-empty-ico");

    const plus = el("span", "cosplay-thumb-plus");
    plus.appendChild(ikona("i-plus"));

    thumb.replaceChildren(cam, plus);
    thumb.onclick = () => wybierzZdjecieDlaWpisu(w, thumb);
}

function zbudujMiniaturkeCosplay(w) {
    const thumb = el("button", "cosplay-thumb");
    thumb.type = "button";

    if (w.imageUrl) {
        thumb.title = "Powiększ zdjęcie";
        thumb.setAttribute("aria-label", `Zobacz zdjęcie cosplayu ${w.nazwa}`);

        const img = document.createElement("img");
        img.src = w.imageUrl;
        img.alt = `Cosplay ${w.nazwa}`;
        img.loading = "lazy";
        img.onerror = () => {
            if (thumb.dataset.broken) return;
            thumb.dataset.broken = "1";
            ustawMiniaturkePusta(thumb, w);
        };

        thumb.appendChild(img);
        thumb.onclick = () => otworzLightbox(w);
    } else {
        ustawMiniaturkePusta(thumb, w);
    }

    return thumb;
}

function zbudujWiersz(w) {
    const kat = KATEGORIE[w.kat];

    const wiersz = el("div", "item");
    wiersz.dataset.kat = w.kat;
    if (w.id === nowyId) wiersz.classList.add("nowy");

    let lewyEl;
    if (w.kat === "cosplay") {
        lewyEl = zbudujMiniaturkeCosplay(w);
    } else {
        lewyEl = el("span", "item-ico");
        lewyEl.title = kat.label;
        lewyEl.appendChild(ikona(kat.ikona));
    }

    const body = el("div", "item-body");
    body.appendChild(el("strong", "item-nazwa", w.nazwa));

    const meta = el("div", "item-meta");
    if (aktywnyFiltr === "wszystko") meta.appendChild(el("span", "tag", kat.label));
    if (w.prosbaOd) {
        meta.appendChild(el("span", "tag tag-prosba", `prośba od ${OSOBY[w.prosbaOd].dopelniacz}`));
    }
    body.appendChild(meta);

    const del = el("button", "item-del");
    del.type = "button";
    del.setAttribute("aria-label", `Usuń ${w.nazwa}`);
    del.appendChild(ikona("i-x"));
    del.onclick = () => usun(w);

    wiersz.append(lewyEl, body, del);
    return wiersz;
}

function render() {
    const liczniki = { wszystko: wpisy.length, gra: 0, film: 0, cosplay: 0, todo: 0 };
    for (const w of wpisy) liczniki[w.kat]++;

    document.querySelectorAll("[data-licznik]").forEach(e => {
        e.textContent = liczniki[e.dataset.licznik];
    });

    document.querySelectorAll(".filtr").forEach(b => {
        const on = b.dataset.filtr === aktywnyFiltr;
        b.classList.toggle("active", on);
        b.setAttribute("aria-pressed", String(on));
    });

    for (const osoba of Object.keys(OSOBY)) {
        const lista = wpisy.filter(w =>
            w.osoba === osoba && (aktywnyFiltr === "wszystko" || w.kat === aktywnyFiltr));

        document.getElementById(`lista${osoba}`).replaceChildren(...lista.map(zbudujWiersz));
        document.getElementById(`licznik${osoba}`).textContent = lista.length;
    }

    nowyId = null;

    if (aktywnyLightboxWpis) {
        const aktualny = wpisy.find(
            x => x.id === aktywnyLightboxWpis.id && x.tabela === aktywnyLightboxWpis.tabela
        );
        if (!aktualny || !aktualny.imageUrl) {
            zamknijLightbox();
        } else if (aktualny !== aktywnyLightboxWpis) {
            otworzLightbox(aktualny);
        }
    }
}

function ustawFiltr(filtr) {
    aktywnyFiltr = filtr;
    localStorage.setItem("filtr", filtr);
    render();
}

document.querySelectorAll(".filtr").forEach(b => {
    b.addEventListener("click", () => ustawFiltr(b.dataset.filtr));
});

function wybranaKategoria() {
    return document.querySelector('input[name="kategoria"]:checked').value;
}

function odswiezFormularz() {
    const kat = KATEGORIE[wybranaKategoria()];
    nazwaInput.placeholder = kat.placeholder;
    addBtnLabel.textContent = kat.przycisk;
    const czyCosplay = kat.tabela === "cosplays";
    dlaKogoEl.hidden = !czyCosplay;
    cosplayUploadEl.hidden = !czyCosplay;
}

function walidujPlikObrazka(file) {
    if (!czyObrazek(file)) {
        alert("Wybierz proszę plik graficzny (np. JPG, PNG, WebP).");
        return false;
    }
    if (file.size > MAX_IMAGE_BYTES) {
        alert("Zdjęcie jest za duże (maksymalnie 15 MB).");
        return false;
    }
    return true;
}

function ustawWybraneZdjecie(file) {
    if (!walidujPlikObrazka(file)) return;

    if (wybranyPreviewUrl) URL.revokeObjectURL(wybranyPreviewUrl);
    wybraneZdjecie = file;
    wybranyPreviewUrl = URL.createObjectURL(file);

    cosplayUploadImg.src = wybranyPreviewUrl;
    cosplayUploadPrev.hidden = false;
    cosplayUploadIco.hidden = true;
    cosplayUploadClear.hidden = false;
    cosplayUploadTitle.textContent = file.name || "Wybrane zdjęcie";
    cosplayUploadHint.textContent = `${formatujRozmiar(file.size)} • kliknij, żeby zmienić`;
    cosplayUploadHint.hidden = false;
}

function wyczyscWybraneZdjecie() {
    if (wybranyPreviewUrl) {
        URL.revokeObjectURL(wybranyPreviewUrl);
        wybranyPreviewUrl = null;
    }
    wybraneZdjecie = null;
    cosplayFileInput.value = "";
    cosplayUploadImg.removeAttribute("src");
    cosplayUploadPrev.hidden = true;
    cosplayUploadIco.hidden = false;
    cosplayUploadClear.hidden = true;
    cosplayUploadTitle.textContent = "Dodaj fotku uwu";
    cosplayUploadHint.textContent = "";
    cosplayUploadHint.hidden = true;
}

function wybierzZdjecieDlaWpisu(w, thumbBtn = null) {
    celUploadu = { wpis: w, thumbBtn };
    rowFileInput.value = "";
    rowFileInput.click();
}

function otworzLightbox(w) {
    if (!w.imageUrl) return;
    aktywnyLightboxWpis = w;
    lightboxImg.src = w.imageUrl;
    lightboxImg.alt = `Cosplay ${w.nazwa}`;
    lightboxTitle.textContent = w.nazwa;

    const metaCz = [OSOBY[w.osoba].imie];
    if (w.prosbaOd) metaCz.push(`prośba od ${OSOBY[w.prosbaOd].dopelniacz}`);
    lightboxMeta.textContent = metaCz.join(" • ");

    lightboxOverlay.classList.add("visible");
    lightboxEl.hidden = false;
}

function zamknijLightbox() {
    aktywnyLightboxWpis = null;
    lightboxOverlay.classList.remove("visible");
    lightboxEl.hidden = true;
    lightboxImg.removeAttribute("src");
}

function opisBleduZapisuZdjecia(err) {
    const msg = err?.message || "";
    if (/row-level security|permission|policy|not allowed|403|401/i.test(msg)) {
        return "Brak uprawnień RLS w Supabase do zapisu w buckecie cosplay-images lub tabeli cosplays.";
    }
    if (/image_url|42703/i.test(msg)) {
        return "W tabeli cosplays w Supabase brakuje kolumny image_url.";
    }
    return "Nie udało się zapisać zdjęcia :(";
}

async function zapiszZdjecieDlaWpisu(w, file, thumbBtn) {
    if (!walidujPlikObrazka(file)) return;
    if (!maKolumneImageUrl) {
        alert("Dodaj najpierw kolumnę image_url w tabeli cosplays w Supabase.");
        return;
    }

    if (thumbBtn) thumbBtn.classList.add("is-uploading");
    lightboxChangeBtn.disabled = true;
    lightboxDeleteBtn.disabled = true;

    const stareUrl = w.imageUrl;
    let noweUrl = null;

    try {
        const uploaded = await wyslijObrazek(file, `cosplays/${w.osoba}`);
        noweUrl = uploaded.publicUrl;

        const { data, error } = await supabase
            .from("cosplays")
            .update({ image_url: noweUrl })
            .eq("id", w.id)
            .select("id")
            .single();

        if (error || !data) throw error || new Error("Brak uprawnień UPDATE w tabeli cosplays");

        w.imageUrl = noweUrl;
        if (stareUrl && stareUrl !== noweUrl) {
            await usunObrazekZStorage(stareUrl);
        }

        render();
        if (aktywnyLightboxWpis && aktywnyLightboxWpis.id === w.id) {
            otworzLightbox(w);
        }
    } catch (err) {
        console.error("Błąd uploadu zdjęcia:", err);
        if (noweUrl) await usunObrazekZStorage(noweUrl);
        alert(opisBleduZapisuZdjecia(err));
    } finally {
        if (thumbBtn) thumbBtn.classList.remove("is-uploading");
        lightboxChangeBtn.disabled = false;
        lightboxDeleteBtn.disabled = false;
    }
}

async function usunZdjecieWpisu(w) {
    if (!w.imageUrl) return;
    lightboxChangeBtn.disabled = true;
    lightboxDeleteBtn.disabled = true;

    const stareUrl = w.imageUrl;
    try {
        const { data, error } = await supabase
            .from("cosplays")
            .update({ image_url: null })
            .eq("id", w.id)
            .select("id")
            .single();

        if (error || !data) throw error || new Error("Brak uprawnień UPDATE w tabeli cosplays");

        w.imageUrl = null;
        await usunObrazekZStorage(stareUrl);
        zamknijLightbox();
        render();
    } catch (err) {
        console.error("Błąd usuwania zdjęcia:", err);
        alert(opisBleduZapisuZdjecia(err));
    } finally {
        lightboxChangeBtn.disabled = false;
        lightboxDeleteBtn.disabled = false;
    }
}

document.querySelectorAll('input[name="kategoria"]').forEach(r => {
    r.addEventListener("change", () => {
        localStorage.setItem("kategoria", r.value);
        odswiezFormularz();
        nazwaInput.focus();
    });
});

async function dodaj(e) {
    e.preventDefault();

    const nazwa = nazwaInput.value.trim();
    if (!nazwa) { alert("A może coś wpiszesz?"); nazwaInput.focus(); return; }

    const ja  = localStorage.getItem("wybranaOsoba");
    if (!OSOBY[ja]) { alert("Nuh uh, coś poszło nie tak."); return; }

    const kat = wybranaKategoria();
    addBtn.disabled = true;

    let uploadedUrl = null;
    try {
        let zapytanie;

        if (kat === "cosplay") {
            const prosba = document.querySelector('input[name="dlaKogo"]:checked').value === "prosba";
            const docelowaOsoba = prosba ? drugaOsoba(ja) : ja;

            if (wybraneZdjecie) {
                if (!maKolumneImageUrl) {
                    alert("Dodaj najpierw kolumnę image_url w tabeli cosplays w Supabase, żeby zapisywać zdjęcia.");
                    return;
                }
                addBtnLabel.textContent = "Wysyłanie zdjęcia…";
                const uploaded = await wyslijObrazek(wybraneZdjecie, `cosplays/${docelowaOsoba}`);
                uploadedUrl = uploaded.publicUrl;
            }

            const payload = {
                osoba: docelowaOsoba,
                nazwa,
                typ: prosba ? "prośba" : "własne",
                od_kogo: ja,
            };
            if (uploadedUrl) payload.image_url = uploadedUrl;

            zapytanie = supabase.from("cosplays").insert(payload);
        } else {
            zapytanie = supabase.from("items").insert({ osoba: ja, nazwa, kategoria: KATEGORIE[kat].db });
        }

        const { data, error } = await zapytanie.select("id").single();

        if (error) {
            console.error("Błąd zapisu:", error);
            if (uploadedUrl) await usunObrazekZStorage(uploadedUrl);
            alert(kat === "cosplay" ? "O chuj, cosplay nie przeszedł!" : "O chuj, nie działa");
            return;
        }

        nazwaInput.value = "";
        nazwaInput.focus();
        nowyId = data.id;
        if (kat === "cosplay") wyczyscWybraneZdjecie();

        if (aktywnyFiltr !== "wszystko" && aktywnyFiltr !== kat) {
            aktywnyFiltr = kat;
            localStorage.setItem("filtr", kat);
        }

        await wczytaj();
    } catch (err) {
        console.error("Błąd uploadu:", err);
        if (uploadedUrl) await usunObrazekZStorage(uploadedUrl);
        alert(opisBleduZapisuZdjecia(err));
    } finally {
        addBtn.disabled = false;
        addBtnLabel.textContent = KATEGORIE[wybranaKategoria()].przycisk;
    }
}

addForm.addEventListener("submit", dodaj);

async function usun(w) {
    const { error } = await supabase.from(w.tabela).delete().eq("id", w.id);
    if (error) { console.error(error); alert("Nie udało się usunąć"); return; }

    if (w.tabela === "cosplays" && w.imageUrl) {
        await usunObrazekZStorage(w.imageUrl);
    }

    if (aktywnyLightboxWpis && aktywnyLightboxWpis.id === w.id) {
        zamknijLightbox();
    }

    wpisy = wpisy.filter(x => x !== w);
    render();
}

function wlaczRealtime() {
    supabase
        .channel("checklist")
        .on("postgres_changes", { event: "*", schema: "public", table: "items" },    wczytaj)
        .on("postgres_changes", { event: "*", schema: "public", table: "cosplays" }, wczytaj)
        .subscribe();
}

function showApp() {
    const ja = localStorage.getItem("wybranaOsoba");
    const druga = drugaOsoba(ja);

    modalEl.classList.remove("visible");
    modalOverlay.classList.remove("visible");
    navButtons.hidden = false;

    document.getElementById("userChipName").textContent = OSOBY[ja].imie;
    document.getElementById("userChipIco").setAttribute("href", `#${OSOBY[ja].ikona}`);
    document.getElementById("prosbaLabel").textContent = `Prośba do ${OSOBY[druga].dopelniacz}`;

    wczytaj();
    wlaczRealtime();
}

function handleLogin() {
    const wpisaneHaslo = document.getElementById("hasloInput").value.trim();
    let wybranaOsoba = null;
    for (const r of document.getElementsByName("osoba")) if (r.checked) wybranaOsoba = r.value;

    if (wpisaneHaslo !== "BMW") { alert("Naucz sie pisać"); return; }
    if (!wybranaOsoba)           { alert("A kto wybiera?"); return; }

    localStorage.setItem("wybranaOsoba", wybranaOsoba);
    localStorage.setItem("hasloOK", "true");
    document.getElementById("hasloInput").value = "";
    showApp();
}

function handleLogout() {
    localStorage.removeItem("wybranaOsoba");
    localStorage.removeItem("hasloOK");
    location.reload();
}

document.addEventListener("DOMContentLoaded", () => {
    const zapamietana = localStorage.getItem("kategoria");
    const radio = KATEGORIE[zapamietana] &&
        document.querySelector(`input[name="kategoria"][value="${zapamietana}"]`);
    if (radio) radio.checked = true;
    odswiezFormularz();

    const user    = localStorage.getItem("wybranaOsoba");
    const hasloOK = localStorage.getItem("hasloOK");

    if (OSOBY[user] && hasloOK === "true") {
        showApp();
    } else {
        modalEl.classList.add("visible");
        modalOverlay.classList.add("visible");
    }

    document.getElementById("modalBtn").addEventListener("click", handleLogin);
    document.getElementById("hasloInput").addEventListener("keydown", e => {
        if (e.key === "Enter") handleLogin();
    });
    logoutBtn.addEventListener("click", handleLogout);

    cosplayUploadBtn.addEventListener("click", () => cosplayFileInput.click());
    cosplayFileInput.addEventListener("change", () => {
        const file = cosplayFileInput.files?.[0];
        if (file) ustawWybraneZdjecie(file);
    });
    cosplayUploadClear.addEventListener("click", wyczyscWybraneZdjecie);

    cosplayUploadEl.addEventListener("dragover", e => {
        e.preventDefault();
        cosplayUploadEl.classList.add("is-dragover");
    });
    cosplayUploadEl.addEventListener("dragleave", () => {
        cosplayUploadEl.classList.remove("is-dragover");
    });
    cosplayUploadEl.addEventListener("drop", e => {
        e.preventDefault();
        cosplayUploadEl.classList.remove("is-dragover");
        const file = e.dataTransfer?.files?.[0];
        if (file) ustawWybraneZdjecie(file);
    });

    document.addEventListener("paste", e => {
        if (wybranaKategoria() !== "cosplay" || modalEl.classList.contains("visible") || !lightboxEl.hidden) {
            return;
        }
        const items = e.clipboardData?.items;
        if (!items) return;
        for (const item of items) {
            if (item.type.startsWith("image/")) {
                const file = item.getAsFile();
                if (file) {
                    ustawWybraneZdjecie(file);
                    break;
                }
            }
        }
    });

    rowFileInput.addEventListener("change", () => {
        const file = rowFileInput.files?.[0];
        const cel = celUploadu;
        celUploadu = null;
        if (file && cel?.wpis) {
            zapiszZdjecieDlaWpisu(cel.wpis, file, cel.thumbBtn);
        }
    });

    lightboxClose.addEventListener("click", zamknijLightbox);
    lightboxOverlay.addEventListener("click", zamknijLightbox);
    lightboxChangeBtn.addEventListener("click", () => {
        if (aktywnyLightboxWpis) wybierzZdjecieDlaWpisu(aktywnyLightboxWpis);
    });
    lightboxDeleteBtn.addEventListener("click", () => {
        if (aktywnyLightboxWpis) usunZdjecieWpisu(aktywnyLightboxWpis);
    });
    document.addEventListener("keydown", e => {
        if (e.key === "Escape" && !lightboxEl.hidden) zamknijLightbox();
    });
});