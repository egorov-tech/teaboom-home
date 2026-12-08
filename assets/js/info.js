/* Текст из админки (статьи, вакансии, описания способов доставки и оплаты) приходит как есть:
   пустые <p></p>, <h2></h2>, переносы <br> в начале и конце заголовков, по три <br> подряд.
   Чистим только показ — данные в админке не трогаем. Без скрипта текст тоже читается. */
(() => {
  "use strict";

  const isBlank = (el) => !el.textContent.replace(/[\s ​]/g, "") && !el.querySelector("img, iframe, video, table, hr");

  document.querySelectorAll(".info-body").forEach((body) => {
    // Пустые абзацы, заголовки, ячейки-обёртки.
    body.querySelectorAll("p, h1, h2, h3, h4, h5, h6, li, span, div").forEach((el) => {
      if (isBlank(el)) el.remove();
    });

    // <br> в начале и в конце блока и больше одного подряд.
    [body, ...body.querySelectorAll("p, h2, h3, h4, li, div, span")].forEach((el) => {
      const trim = (pick) => {
        let node = pick(el);
        while (node && ((node.nodeType === 3 && !node.nodeValue.trim()) || node.nodeName === "BR")) {
          const next = pick === first ? node.nextSibling : node.previousSibling;
          node.remove();
          node = next;
        }
      };
      const first = (e) => e.firstChild;
      const last = (e) => e.lastChild;
      trim(first);
      trim(last);
      // Повтор переноса — только если между ними одни пробелы (CSS «br + br» видит и пару с текстом).
      el.querySelectorAll("br").forEach((br) => {
        let prev = br.previousSibling;
        while (prev && prev.nodeType === 3 && !prev.nodeValue.trim()) prev = prev.previousSibling;
        if (prev && prev.nodeName === "BR") br.remove();
      });
    });

    // Короткое слово — к следующему (как typo.js на сервере): текст из админки без неразрывных
    // пробелов, а «&nbsp;и может» сборочный типограф не ловит.
    const SHORT = /(^|[\s(«„"—–-])(а|в|и|к|о|с|у|я|во|до|за|из|ко|на|не|ни|но|об|от|по|со|без|для|под|над|при|про|или|что)[ \t\r\n]+(?=\S)/gi;
    const TAIL = /(^|[\s(«„"—–-])(а|в|и|к|о|с|у|я|во|до|за|из|ко|на|не|ни|но|об|от|по|со|без|для|под|над|при|про|или|что)[ \t\r\n]+$/i;
    const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      let out = node.nodeValue, prev;
      do { prev = out; out = out.replace(SHORT, "$1$2\u00a0"); } while (out !== prev);
      out = out.replace(TAIL, "$1$2\u00a0");
      if (out !== node.nodeValue) node.nodeValue = out;
    }

    // Уровни заголовков из админки прыгают (h2 → h4): для поисковиков и экранного диктора выравниваем
    // aria-level (не больше предыдущего + 1), вид — прежний. Верхний уровень текста — h2 (h1 — заголовок страницы).
    let prevLevel = 1;
    body.querySelectorAll("h1, h2, h3, h4, h5, h6").forEach((h) => {
      const level = Math.max(2, +h.tagName[1]);
      const fixed = Math.min(level, prevLevel + 1);
      if (fixed !== +h.tagName[1]) h.setAttribute("aria-level", String(fixed));
      prevLevel = fixed;
    });

    // Таблицы — в прокрутку, чтобы страница не становилась шире экрана.
    body.querySelectorAll("table").forEach((table) => {
      if (table.parentElement.classList.contains("info-table")) return;
      const wrap = document.createElement("div");
      wrap.className = "info-table";
      table.before(wrap);
      wrap.append(table);
    });
  });

  // Оглавление статьи в правой колонке: верхний уровень заголовков текста, если их от 2 до 10.
  const toc = document.querySelector("[data-article-toc]");
  const article = document.querySelector(".info__sheet.info-body");
  const norm = (t) => t.replace(/\s+/g, " ").trim().toLowerCase();
  // Своё оглавление в тексте из админки: ссылка на якорь, которого нет (#p5 при p1–p4),
  // ведёт к заголовку с тем же текстом.
  const ownLinks = article ? [...article.querySelectorAll('a[href^="#"]')].filter((a) => a.getAttribute("href").length > 1) : [];
  ownLinks.forEach((a, i) => {
    const id = decodeURIComponent(a.getAttribute("href").slice(1));
    if (document.getElementById(id) || document.getElementsByName(id).length) return;
    const h = [...article.querySelectorAll("h2, h3, h4")].find((x) => norm(x.textContent) === norm(a.textContent));
    if (!h) return;
    if (!h.id) h.id = `part-own-${i + 1}`;
    a.setAttribute("href", `#${h.id}`);
  });
  // Своё оглавление в тексте (список только из ссылок #…): на широком экране его заменяет
  // правое «В статье», на телефоне остаётся в тексте.
  const ownList = ownLinks.length >= 2 ? ownLinks[0].closest("ol, ul") : null;
  const ownIsToc = ownList && [...ownList.querySelectorAll("li")].every((li) => li.querySelector('a[href^="#"]'));
  if (toc && article) {
    const tags = ["h2", "h3", "h4"];
    for (const tag of tags) {
      const heads = [...article.querySelectorAll(tag)].filter((h) => h.textContent.trim());
      if (!heads.length) continue;
      if (heads.length < 2 || heads.length > 10) break;
      const list = toc.querySelector("ol");
      let last = null;
      heads.forEach((h, i) => {
        const text = (h.innerText || h.textContent).replace(/\s+/g, " ").trim();
        // Продолжение предыдущего заголовка, набранное отдельным («от 40 000 руб.» под «Курьер»).
        if (last && /^[a-zа-яё0-9]/.test(text)) {
          last.textContent += ` ${text}`;
          return;
        }
        if (!h.id) h.id = `part-${i + 1}`;
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.className = "toc__link";
        a.href = `#${h.id}`;
        a.textContent = text;
        li.append(a);
        list.append(li);
        last = a;
      });
      if (list.children.length < 2) break;
      toc.hidden = false;
      if (ownIsToc) ownList.classList.add("info-own-toc");
      break;
    }
  }

  // Правая колонка закреплена при прокрутке длинной статьи. Если она выше экрана, прилипает её низ:
  // сначала прокручивается до конца вместе со страницей, потом стоит — видно всё, пустоты справа нет.
  const aside = document.querySelector(".info-aside");
  if (aside) {
    const fit = () => {
      if (getComputedStyle(aside).position !== "sticky") return;
      const pin = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--pin-h")) || 72;
      const gap = 16;
      const h = aside.offsetHeight;
      aside.style.top = h + pin + gap * 2 > innerHeight ? `${Math.round(innerHeight - h - gap)}px` : "";
    };
    fit();
    addEventListener("resize", fit);
    if ("ResizeObserver" in window) new ResizeObserver(fit).observe(aside);
  }
})();
