// 오른쪽 편집 칸: "만약 ~라면 → ~한다" 문장으로 보여주고, 줄을 누르면 그 자리에서 고친다.
import * as M from "./model.js";
import { actSentence, condParts, actParts, josa } from "./words.js";
import {
  S, h, $, asset, hasLogic, setGameName, catRoom, catNode, allNodes, objectOf, roomData, gameFile, markDirty, K, names, validate,
  allRoomData, objectActions, objectConditions, walkConditions, stateNameOf, CLICKABLE, GAME_FILE,
  ask, matchText, imageUses, hooks, prop, group, menuButton, isRemoved,
  SOUND_DIR, soundList, isSoundFile,
  slideWords, sceneEventLabel,
} from "./core.js";
import { openWizard } from "./wizards.js";
import { createdSection, uploadImage, uploadSound } from "./create.js";
import { layoutSection, folderPanel, deleteNode } from "./stage.js";
import { timelineEditor } from "./timeline.js";
import { animField, animHooks, animImg, pickAnim, openAnimEditor, animName } from "./anims.js";
import { sceneField } from "./scenes.js";
import { itemsPanel } from "./items.js";
import { historyPanel } from "./history.js";
import { linesPanel } from "./lines.js";
import { solverSection, openFlow } from "./checkview.js";
import { toast, modal, everyAction, everyCondition, roomFile, readCond, readAct, renameStateKey, uniqueStateKey, thingByState, thingName, thumbOf, thingOfNode, stateKeyUses, condFor, actFor } from "./core.js";
import { ownerThing, makeStatesDialog } from "./things.js";
import { previewNow, pickCondition, pickAction, stateCondEditor, stateActEditor, statesCard, roomStates, convertibleFlag, flagToStateDialog } from "./things.js";

export const ui = { select: () => {}, selectRoom: () => {} };   // app.js 가 채운다

let summaryUpdaters = [];
export function refreshSummaries() {
  summaryUpdaters = summaryUpdaters.filter((u) => u.el.isConnected);
  for (const u of summaryUpdaters) u.el.textContent = u.fn();
}
function live(fn, cls = "") {
  const el = h("span", { class: cls }, fn());
  summaryUpdaters.push({ el, fn });
  return el;
}

// 머리 그림만 다시 그린다 (칸 전체를 다시 그리면 쓰던 글자 칸이 사라지므로)
export function refreshHead() {
  const el = document.querySelector("#panel .ph-thumb");
  if (!el || !S.selected || !catNode(S.selected)) return;
  const pic = previewNow(S.selected);
  el.classList.toggle("empty", !pic);
  el.replaceChildren(...(pic ? [pic] : []));
}

export function renderPanel() {
  const panel = $("#panel");
  panel.innerHTML = "";
  summaryUpdaters = [];
  if (S.selected === "__game") return panel.append(gamePanel());
  if (S.selected === "__items") return panel.append(itemsPanel());
  if (S.selected === "__history") return panel.append(historyPanel());
  if (S.selected === "__lines") return panel.append(linesPanel());
  if (S.selected === "__problems") return panel.append(problemsPanel());
  if (typeof S.selected === "string" && S.selected.startsWith("__folder:")) return panel.append(folderPanel(section));
  const n = S.selected && catNode(S.selected);
  panel.append(n ? objectPanel(n) : roomPanel());
}

// 칸 하나. 제목 줄을 누르면 접고 편다 (접은 것은 기억한다).
//   title 은 글자, 또는 { key, title, count, actions(제목 줄 오른쪽 단추), open(처음에 펼칠지) }
const SEC_KEY = "projectcr-tool-sections";
const secOpen = (() => { try { return JSON.parse(localStorage.getItem(SEC_KEY) || "{}"); } catch (_) { return {}; } })();
export function section(title, help, ...body) {
  const o = title && typeof title === "object" && !(title instanceof Node) ? title : { title };
  const key = o.key || String(o.title).replace(/[0-9()]+/g, "").trim();
  const open = key in secOpen ? secOpen[key] : o.open !== false;
  const det = h("details", { class: "sec", open, "data-key": key },
    h("summary", { class: "sec-head" },
      h("span", { class: "sec-chev" }, "›"),
      h("span", { class: "sec-title" }, o.title),
      o.count !== undefined && o.count !== null && o.count !== "" ? h("span", { class: "sec-count" }, o.count) : null,
      h("span", { class: "spacer" }),
      o.actions ? h("span", { class: "sec-actions", onclick: (e) => e.preventDefault() }, o.actions) : null),
    h("div", { class: "sec-body" }, help ? h("p", { class: "sec-help" }, help) : null, ...body));
  det.addEventListener("toggle", () => { secOpen[key] = det.open; try { localStorage.setItem(SEC_KEY, JSON.stringify(secOpen)); } catch (_) { /* 저장 불가 */ } });
  return det;
}
// 컴포넌트 한 칸 (유니티의 인스펙터처럼). 머리 줄: 접기, 켜고 끄기(또는 고정 표시), 이름, 개수, 단추, 떼기.
//   o: { key, title, count, actions, open, off(꺼짐), toggle(켜기 함수), remove(떼기 함수), locked(뗄 수 없는 까닭) }
export function comp(o, help, ...body) {
  const key = "c-" + o.key;
  const open = key in secOpen ? secOpen[key] : o.open !== false;
  const helpKey = key + ":help";
  const bodyEl = h("div", { class: "sec-body" },
    o.off ? h("p", { class: "note" }, "꺼져 있습니다. 정한 것은 남아 있지만 게임에서는 쓰지 않습니다.") : null,
    help ? h("p", { class: "sec-help" }, help) : null,
    o.actions ? h("div", { class: "comp-tools" }, o.actions) : null, ...body);
  const hasHelp = !!bodyEl.querySelector(".sec-help, .help");
  const det = h("details", { class: "sec comp" + (o.off ? " comp-off" : "") + (secOpen[helpKey] ? " show-help" : ""), open, "data-key": key });
  const helpBtn = hasHelp ? h("button", { class: "icon-btn help-btn" + (secOpen[helpKey] ? " on" : ""), title: "설명 보기", onclick: (e) => {
    e.preventDefault(); e.stopPropagation();
    secOpen[helpKey] = !secOpen[helpKey];
    det.classList.toggle("show-help", secOpen[helpKey]);
    helpBtn.classList.toggle("on", secOpen[helpKey]);
    if (secOpen[helpKey]) det.open = true;
    try { localStorage.setItem(SEC_KEY, JSON.stringify(secOpen)); } catch (_) { /* 저장 불가 */ }
  } }, "?") : null;
  det.append(
    h("summary", { class: "sec-head" },
      h("span", { class: "sec-chev" }, "›"),
      h("span", { class: "comp-chip", title: o.locked || "" }, (o.chip || o.title).slice(0, 1)),
      h("span", { class: "sec-title" }, h("b", {}, o.title), h("span", { class: "comp-word" }, " 컴포넌트")),
      o.count ? h("span", { class: "sec-count" }, o.count) : null,
      h("span", { class: "spacer" }),
      o.toggle ? h("label", { class: "switch", title: o.off ? "켜기" : "끄기 (정한 것은 남기고 게임에서만 쓰지 않음)", onclick: (e) => e.stopPropagation() },
        h("input", { type: "checkbox", checked: !o.off, onchange: (e) => o.toggle(e.target.checked) }), h("span", {})) : null,
      helpBtn,
      menuButton([
        o.remove ? { label: "컴포넌트 떼기", run: o.remove, danger: true } : { label: "뗄 수 없는 컴포넌트", disabled: true, hint: o.locked || "" },
      ], "컴포넌트 메뉴")),
    bodyEl);
  det.addEventListener("toggle", () => { secOpen[key] = det.open; try { localStorage.setItem(SEC_KEY, JSON.stringify(secOpen)); } catch (_) { /* 저장 불가 */ } });
  return det;
}
// 칸 안의 작은 묶음 (제목 + 내용)
export function block(title, ...body) {
  return h("div", { class: "block" }, title ? h("div", { class: "block-title" }, title) : null, ...body);
}

// ------------------------------------------------------------------ 방 / 게임 공통 / 검사

function roomPanel() {
  const d = roomData();
  const onCh = () => markDirty();
  const objs = (d.objects || []).filter(hasLogic);
  return h("div", { class: "panel" },
    h("div", { class: "panel-head" },
      h("div", { class: "ph-text" },
        h("input", { class: "name-input", value: d.title || "", placeholder: names.room(S.roomId), title: "이 방의 이름. 편집기 어디서나 이 이름으로 보입니다.",
          oninput: (e) => { d.title = e.target.value.trim(); if (!d.title) delete d.title; onCh(); }, onchange: () => ui.renderTop && ui.renderTop() }),
        h("div", { class: "ph-kind" }, `방 ${S.roomId}. 왼쪽 화면에서 물건을 누르면 그 물건을 고칩니다.`),
        h("label", { class: "owner-field", title: "이 방을 맡은 사람. 위의 방 목록에 이름과 함께 보입니다." }, h("span", {}, "담당"),
          h("input", { value: d.owner || "", placeholder: "예: 희진",
            oninput: (e) => { d.owner = e.target.value.trim(); if (!d.owner) delete d.owner; onCh(); }, onchange: () => ui.renderTop && ui.renderTop() })))),
    section({ key: "room-goal", title: "이 방의 목표", actions: [
      h("button", { class: "btn small", onclick: () => ui.select("__problems") }, "막힘 검사"),
      h("button", { class: "btn small", onclick: () => openFlow(S.roomId) }, "흐름도")] },
      "플레이어가 이 방에서 해내야 하는 일입니다. 비워 두면 다른 방으로 가거나 엔딩을 보는 것을 목표로 봅니다.",
      condLines(d, "goal", onCh, "정하지 않음", "＋ 목표 조건")),
    roomStates(section),
    section({ key: "room-enter", title: "방에 들어올 때" }, null,
      catRoom() && catRoom().bgm ? h("p", { class: "note" }, `배경음악: ${names.file(catRoom().bgm)}. 게임 씬에서 정한 것이라 여기서는 바꾸지 못합니다. 아래에 '음악 바꾸기'를 넣으면 이 음악이 시작된 뒤 그 음악으로 바뀝니다.`) : null,
      block("처음 한 번만", actLines(d, "on_first_enter", onCh)),
      block("들어올 때마다", actLines(d, "on_enter", onCh))),
    section({ key: "room-objs", title: "무언가 정해진 물건", count: `${objs.length}개`, open: false }, null,
      h("div", { class: "obj-list" }, objs.map((o) => h("div", { class: "node-row", onclick: () => ui.select(o.node) }, names.object(o.node))))),
    section({ key: "room-memo", title: "메모", open: false }, null, h("textarea", { rows: 3, value: d.memo || "", placeholder: "이 방 메모 (나만 봄)",
      oninput: (e) => { d.memo = e.target.value; if (!d.memo) delete d.memo; onCh(); } })),
  );
}

function gamePanel() {
  const d = gameFile().data;
  const onCh = () => markDirty(GAME_FILE);
  return h("div", {},
    h("h2", {}, "게임 공통"),
    section("아이템을 맞지 않는 곳에 썼을 때", "아이템을 고른 채 물건을 눌렀는데 그 물건에 그 아이템을 쓰는 경우가 없을 때의 반응입니다. 자막이 너무 자주 나오지 않게 처음에는 꺼 두었습니다. 끄면 평소처럼 눌립니다.",
      wrongUseSwitch(d, onCh),
      d.wrong_use ? block("아이템마다 정하지 않았으면 이것을 합니다", actLines(d, "item_default", onCh)) : null),
    section({ key: "game-subtitle", title: "자막 모양" }, "모든 자막(물건을 눌렀을 때, 아이템, 장면)에 똑같이 쓰는 모양입니다. 장면 자막은 글씨 크기, 글씨체, 색만 따릅니다. 바꾸면 아래 미리보기가 게임 화면 그대로 바뀝니다.",
      subtitleStyleEditor(d, onCh)),
    section("기록", "물건 상태로 나타내지 않은 기록입니다. 이름을 고치면 편집기 어디서나 그 이름으로 보입니다. 어떤 물건의 모습이 바뀌는 일이라면 '물건 상태로 바꾸기'를 눌러 그 물건의 상태로 옮기는 편이 알아보기 쉽습니다.",
      flagTable()),
    section("소리 이름", "소리 파일의 이름입니다. 옆의 재생 단추로 들어 봅니다.",
      nameTable(S.catalog.assets.sounds, "files", (p) => names.file(p), true)),
  );
}

// ------------------------------------------------------------------ 자막 모양 (게임 공통의 "subtitle")
// 게임의 Scripts/hud/subtitle_panel.gd 와 DataLogic.SUBTITLE_DEFAULTS 에 맞춘다.
export const SUBTITLE_DEFAULTS = { size: 36, font: "", color: "#d2d2d2", box: "#000000", box_alpha: 0.9, place: "아래", margin: 31, center: "방" };
const SUB_PAD = { x: 80, v: 60 - 42 };   // 띠 가로 여백, 띠 높이 - 글씨 줄 높이 (기본 글씨체 36px 에서 띠가 60px)
const loadedFonts = new Set();
function fontFamily(path) {
  if (!path) return "NanumGothic, 'Nanum Gothic', sans-serif";
  const fam = "sub-" + path.replace(/[^A-Za-z0-9]/g, "_");
  if (!loadedFonts.has(path)) {
    loadedFonts.add(path);
    const face = new FontFace(fam, `url("${asset(path)}")`);
    face.load().then((f) => document.fonts.add(f)).catch(() => {});
  }
  return `${fam}, sans-serif`;
}

function subtitleStyleEditor(d, onCh) {
  const st = () => ({ ...SUBTITLE_DEFAULTS, ...(d.subtitle || {}) });
  const set = (k, v) => {
    d.subtitle = { ...(d.subtitle || {}) };
    if (v === SUBTITLE_DEFAULTS[k] || v === "" || v === null || Number.isNaN(v)) delete d.subtitle[k]; else d.subtitle[k] = v;
    if (!Object.keys(d.subtitle).length) delete d.subtitle;
    onCh();
    draw();
  };
  const sample = h("input", { value: "여기에는 맞지 않는 것 같다.", title: "미리보기에 쓸 글" });
  // 배경: 지금 고른 방의 첫 벽 그림 (게임 화면처럼 보이게)
  const room = catRoom();
  const bg = room && room.views[0] && room.views[0].nodes.find((n) => n.texture && n.rect && n.rect[2] >= 1000);
  const preview = h("div", { class: "sub-preview", style: bg ? { backgroundImage: `url("${asset(bg.texture)}")`, backgroundSize: `${1720 / 19.2}% 100%`, backgroundRepeat: "no-repeat" } : {} });
  const fonts = (S.catalog.assets.fonts || []);
  const field = (label, input) => h("label", { class: "field" }, h("span", {}, label), input);
  const now = st();
  const controls = h("div", { class: "sub-grid" },
    field("자리", h("select", { onchange: (e) => set("place", e.target.value) }, ["아래", "가운데", "위"].map((v) => h("option", { value: v, selected: now.place === v }, v)))),
    field("화면 끝에서 띄울 거리 (px)", h("input", { type: "number", min: 0, max: 500, value: now.margin, onchange: (e) => set("margin", Math.max(0, +e.target.value)) })),
    field("가로 가운데", h("select", { onchange: (e) => set("center", e.target.value) },
      [["방", "방 화면 가운데 (가방 자리 빼고)"], ["화면", "화면 전체 가운데"]].map(([v, l]) => h("option", { value: v, selected: now.center === v }, l)))),
    field("글씨 크기 (px)", h("input", { type: "number", min: 12, max: 120, value: now.size, onchange: (e) => set("size", Math.min(120, Math.max(12, Math.round(+e.target.value)))) })),
    field("글씨체", h("select", { onchange: (e) => set("font", e.target.value) },
      h("option", { value: "", selected: !now.font }, "기본 (나눔고딕)"),
      fonts.map((f) => h("option", { value: f, selected: now.font === f }, f.split("/").pop().replace(/.[^.]+$/, ""))))),
    field("글씨 색", h("input", { type: "color", value: now.color, onchange: (e) => set("color", e.target.value) })),
    field("띠 색", h("input", { type: "color", value: now.box, onchange: (e) => set("box", e.target.value) })),
    field("띠 진하기 (0 은 투명)", h("input", { type: "range", min: 0, max: 1, step: 0.05, value: now.box_alpha, oninput: (e) => set("box_alpha", +e.target.value) })));
  sample.addEventListener("input", () => draw());
  // 미리보기: 게임 화면(1920×1080)을 줄여서, 게임과 같은 계산으로 띠를 놓는다
  function draw() {
    const v = st();
    const W = 1920, H = 1080, scale = (preview.clientWidth || 320) / W;
    const fam = fontFamily(v.font);
    const ctx = (draw.c ||= document.createElement("canvas")).getContext("2d");
    ctx.font = `${v.size}px ${fam}`;
    const textW = Math.min(ctx.measureText(sample.value || " ").width, 1400);
    const lines = Math.max(1, Math.ceil(ctx.measureText(sample.value || " ").width / 1400));
    const lineH = v.size * 42 / 36;
    const bw = textW + SUB_PAD.x, bh = lineH * lines + SUB_PAD.v;
    const cx = v.center === "화면" ? 960 : 860;
    const top = v.place === "위" ? v.margin : v.place === "가운데" ? (H - bh) / 2 : H - v.margin - bh;
    const hex = (v.box || "#000000").replace("#", "");
    const rgb = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);
    preview.replaceChildren(
      h("div", { class: "sub-inv", style: { width: (200 * scale) + "px" } }),
      h("div", { class: "sub-band", style: {
        left: ((cx - bw / 2) * scale) + "px", top: (top * scale) + "px", width: (bw * scale) + "px", height: (bh * scale) + "px",
        background: `rgba(${rgb.join(",")},${v.box_alpha})`, color: v.color, fontFamily: fam, fontSize: (v.size * scale) + "px", lineHeight: (lineH * scale) + "px",
      } }, sample.value));
  }
  requestAnimationFrame(draw);
  return h("div", {}, controls, field("미리보기 글", sample), preview,
    d.subtitle ? h("button", { class: "small", onclick: () => { delete d.subtitle; onCh(); renderPanel(); } }, "처음 모양으로") : null);
}

// 맞지 않는 곳에 썼을 때 반응 켜기/끄기 (게임 공통의 wrong_use). 아이템 칸에서도 쓴다.
export function wrongUseSwitch(d, onCh, after = () => renderPanel()) {
  return h("label", { class: "check", title: "켜면 아이템을 맞지 않는 곳에 썼을 때 아이템마다 정한 반응(없으면 아래 공통 반응)을 합니다. 끄면 아무 반응 없이 평소처럼 눌립니다." },
    h("input", { type: "checkbox", checked: !!d.wrong_use, onchange: (e) => { if (e.target.checked) d.wrong_use = true; else delete d.wrong_use; onCh(); after(); } }),
    " 맞지 않는 곳에 썼을 때 반응하기 (자막 등)");
}

function flagTable() {
  const list = K.flags().filter((f) => !f.startsWith("collect/") && !(names.thingFlag && names.thingFlag(f)));
  if (!list.length) return h("p", { class: "muted" }, "없습니다. 모두 물건 상태로 되어 있습니다.");
  return h("div", { class: "name-table" }, list.map((id) => {
    const own = ((gameFile().data.names || {}).flags || {})[id] || "";
    return h("div", { class: "row" },
      /[A-Za-z]/.test(id) ? h("input", { value: own, placeholder: names.flag(id), style: { flex: 1 }, onchange: (e) => { setGameName("flags", id, e.target.value.trim()); renderPanel(); } })
        : h("span", { style: { flex: 1 } }, names.flag(id)),
      convertibleFlag(id) ? h("button", { class: "small", title: "이 기록을 어떤 물건의 상태로 바꿉니다. 예를 들어 닫힘과 열림 두 상태를 만들고, 이 기록을 쓰던 곳도 모두 그 상태로 바꿉니다.", onclick: () => flagToStateDialog(id) }, "물건 상태로 바꾸기") : null);
  }));
}

function nameTable(ids, kind, show, playable = false) {
  if (!ids.length) return h("p", { class: "muted" }, "(없음)");
  return h("div", { class: "name-table" }, ids.map((id) => {
    const own = ((gameFile().data.names || {})[kind] || {})[id] || "";
    return h("div", { class: "row" },
      playable ? h("button", { class: "icon", title: "들어 보기", onclick: () => new Audio(asset(id)).play().catch(() => toast("소리를 재생할 수 없습니다.", "warn")) }, "듣기") : null,
      h("input", { value: own, placeholder: show(id), style: { flex: 1 },
        onchange: (e) => { setGameName(kind, id, e.target.value.trim()); renderPanel(); } }));
  }));
}

function problemsPanel() {
  validate();
  const list = S.problems;
  return h("div", {},
    h("h2", {}, "검사"),
    section("끝까지 갈 수 있나 (막힘 검사)", "플레이어가 할 수 있는 행동을 모두 따라가 보고, 목표에 갈 수 있는지와 '더는 진행할 수 없게 되는 순서'가 있는지 찾습니다.", solverSection()),
    h("h3", {}, "오타와 실수"),
    h("p", { class: "help" }, "빨간 줄은 오류입니다. 이대로 저장하면 게임에 들어가지 않습니다. 노란 줄은 한번 확인해 볼 것입니다. 줄을 누르면 그 물건으로 갑니다."),
    list.length ? list.map((p) => h("div", { class: "problem " + p.level, onclick: () => { if (p.roomId && p.roomId !== S.roomId) ui.selectRoom(p.roomId, false); ui.select(p.node); } },
      h("div", {}, `[${p.roomId ? names.room(p.roomId) : "아이템, 조합, 힌트"}] ${p.msg}`), p.hint ? h("div", { class: "hint" }, p.hint) : null))
      : h("p", { class: "good-text" }, "문제가 없습니다 ✓"),
  );
}

// ------------------------------------------------------------------ 물건

function objectPanel(n) {
  const existing = objectOf(n.path);
  const obj = existing || { node: n.path };
  const ensure = () => { if (!objectOf(n.path)) roomData().objects.push(obj); };
  const onCh = () => { ensure(); markDirty(); };
  const keys = n.keys || [];
  const clickable = keys.includes("rules");
  const out = h("div", { class: "panel" });

  // 머리: 그림, 이름, 종류
  const oldName = stateNameOf(obj);
  const nameInput = h("input", { class: "name-input", value: obj.name || "", placeholder: names.object(n.path),
    title: "이 물건의 이름. 눌러서 고칩니다.",
    oninput: (e) => { obj.name = e.target.value.trim(); if (!obj.name) delete obj.name; onCh(); },
    onchange: () => {
      if (obj.states && stateNameOf(obj) !== oldName) {
        const want = stateNameOf(obj);
        const uniq = uniqueStateKey(want, S.roomId, obj);
        if (uniq !== want) { obj.name = uniq; toast(`${josa(want, "은/는")} 다른 물건이 이미 쓰는 이름이라 ${josa(uniq, "으로/로")} 했습니다.`, "warn", 6000); }
        const n2 = renameStateKey(oldName, stateNameOf(obj));
        if (n2) toast(`이 물건의 상태를 쓰는 곳 ${n2}군데의 이름도 바꿨습니다.`, "good");
      }
      renderPanel();
    } });
  const pic = previewNow(n.path);
  out.append(h("div", { class: "panel-head" },
    h("div", { class: "ph-thumb" + (pic ? "" : " empty"), title: "지금 보는 상황에서의 모습" }, pic),
    h("div", { class: "ph-text" }, nameInput,
      h("div", { class: "ph-kind", title: "게임 파일 속 이름: " + n.name }, M.KIND_LABEL[n.kind] || "물건", n.created ? " (편집기에서 만든 물건)" : "")),
    menuButton([
      !n.created && existing && existing.layout ? { label: "원래 자리로", run: () => { delete existing.layout; markDirty(); ui.renderStage(); renderPanel(); } } : null,
      n.rect && !isRemoved(n.path) ? { label: n.created ? "이 물건 지우기" : "이 물건 게임에서 빼기", run: () => deleteNode(n), danger: true } : null,
      existing ? { label: "이 물건에 정한 것 모두 지우기", danger: true, run: () => ask("정한 것 모두 지우기", `${names.object(n.path)}에 정한 것을 모두 지울까요? 물건은 남습니다. 되돌리기로 되살릴 수 있습니다.`, "모두 지우기", () => {
        const d = roomData();
        d.objects = d.objects.filter((o) => o !== existing);
        markDirty();
        renderPanel();
      }, { danger: true }) } : null,
    ], "물건 메뉴")));

  // 컴포넌트 (유니티의 인스펙터처럼). 붙이고 떼고, 켜고 끈다. 끈 것은 정한 것이 남아 있지만 게임은 쓰지 않는다 ("off").
  // 컴포넌트 안은 '값'(정해 두는 것)과 '이벤트'(그때 할 일) 묶음으로 나눈다. 설명은 제목 줄의 ? 를 눌러야 보인다.
  const offSet = new Set(Array.isArray(obj.off) ? obj.off : []);
  const toggle = (id) => (on) => {
    const s = new Set(Array.isArray(obj.off) ? obj.off : []);
    if (on) s.delete(id); else s.add(id);
    if (s.size) obj.off = [...s]; else delete obj.off;
    onCh(); renderPanel();
  };
  S.attached = S.attached || {};
  const added = (S.attached[S.roomId + "|" + n.path] = S.attached[S.roomId + "|" + n.path] || new Set());   // 이번에 붙였지만 아직 비어 있는 것
  const filled = (...ks) => ks.some((k) => obj[k] !== undefined && !(Array.isArray(obj[k]) && !obj[k].length));
  const detach = (id, label, ks) => () => {
    const go = () => { for (const k of ks) delete obj[k]; added.delete(id); toggle(id)(true); };
    if (filled(...ks)) ask("컴포넌트 떼기", `${label} 컴포넌트를 떼면 여기에 정한 것이 지워집니다. 되돌리기로 되살릴 수 있습니다. 뗄까요?`, "떼기", go, { danger: true });
    else go();
  };
  const avail = [];   // 붙일 수 있는 것 (＋ 컴포넌트 추가)

  // 배치 컴포넌트: 모든 물건에 있다 (유니티의 Transform)
  const made = createdSection(n, obj, onCh, null, input, (o, key, cb) => input({ key, type: "image", optional: true }, o, cb));
  const lay = layoutSection(n);
  if (made || lay) out.append(comp({ key: "base", title: "배치", locked: "모든 물건에 있는 컴포넌트라 뗄 수 없습니다" },
    "위치와 크기는 게임 화면 1920×1080 기준입니다. 화면에서 끌어서 옮기거나 파란 모서리를 끌어 크기를 바꿔도 됩니다. 순서 번호는 같은 묶음 안에서 클수록 앞에 보이고, 같은 번호끼리는 원래 순서를 따릅니다.",
    lay, made));

  // 상태 컴포넌트
  const stT = thingOfNode(n.path) || ownerThing(n.path.split("/").slice(0, -1).join("/"));
  if (stT) {
    const mine = stT.path === n.path;
    out.append(statesCard({ n, obj, onCh, input, section: (o, help, ...body) => comp({ ...o, key: mine ? "state" : "state-part", open: mine, chip: "상", title: mine ? "상태" : `${thingName(stT)}의 상태`,
      locked: !mine ? `${thingName(stT)}의 상태입니다. 그 물건을 골라서 고칩니다.` : stT.builtIn ? "장치에 원래 있는 상태라 뗄 수 없습니다" : null,
      remove: mine && !stT.builtIn ? () => {
        const uses = stateKeyUses(stT.key);
        ask("컴포넌트 떼기", uses ? `이 물건의 상태를 ${uses}곳에서 쓰고 있습니다. 떼면 그곳들은 오류가 됩니다. 뗄까요?` : "상태 컴포넌트를 뗄까요? 되돌리기로 되살릴 수 있습니다.", "떼기", () => {
          delete obj.states; delete obj.on_state; delete obj.auto; onCh(); renderPanel();
        }, { danger: true });
      } : null }, help, ...body) }));
  } else avail.push({ id: "state", title: "상태", desc: "닫힘과 열림처럼 여러 모습을 거치는 물건", add: () => makeStatesDialog(n.path, S.roomId, () => renderPanel()) });

  // 클릭 컴포넌트: 누르면 할 일
  if (clickable) {
    if (filled("rules") || added.has("click") || n.kind === "hotspot") {
      out.append(comp({ key: "click", title: "클릭", count: (obj.rules || []).length ? `${obj.rules.length}가지` : "",
        off: offSet.has("click"), toggle: toggle("click"), remove: detach("click", "클릭", ["rules"]),
        actions: [h("button", { class: "btn small", onclick: () => openWizard(n, obj, onCh) }, "패턴으로 만들기")] },
        "누르면 경우를 위에서부터 보고, 조건이 맞는 첫 경우의 동작만 실행합니다. 아이템을 쓰는 경우는 늘 먼저 봅니다. 상태를 바꾸는 동작은 상태 그래프의 화살표와 같은 것이라 어느 쪽에서 고쳐도 됩니다.",
        rulesEditor(obj, onCh, n)));
    } else avail.push({ id: "click", title: "클릭", desc: n.kind === "button" ? "그림 버튼을 누를 수 있는 물건으로 만들고, 누를 때의 동작을 정합니다" : "누를 때의 동작" });
  }

  // 장치 컴포넌트: 노드 종류에서 오는 것이라 뗄 수 없다 (줍기, 퍼즐, 받침대, 조건 감시)
  const vals = [], evs = [];
  if (keys.includes("pickup") && !obj.create) vals.push(prop("줍는 아이템", input({ key: "pickup", type: "item", optional: true, emptyLabel: n.item ? `(그대로: ${names.item(n.item)})` : "(없음)" }, obj, onCh)));
  if (keys.includes("when")) vals.push(group("지켜볼 조건", condLines(obj, "when", onCh, "(조건을 넣으세요)")));
  // 서랍: 게임 씬(Drawer)에서 정한 움직임. 읽기만 한다.
  if (n.kind === "drawer") {
    const kids = allNodes().filter((x) => x.path.startsWith(n.path + "/Contents/") && x.path.split("/").length === n.path.split("/").length + 2);
    const ro = (text) => h("span", { class: "prop-ro" }, text);
    vals.push(
      prop("열림 기록", ro(n.flag ? names.flag(n.flag) : "(없음)")),
      prop("열리면", ro(Array.isArray(n.slide) && slideWords(n.slide) ? slideWords(n.slide) + " 나옴" : "움직이지 않음")),
      prop("열리는 시간", ro(`${n.open_time ?? 0.33}초`)), prop("닫히는 시간", ro(`${n.close_time ?? 0.25}초`)),
      prop("안에 든 것", kids.length ? h("span", { class: "prop-ro" }, ...kids.flatMap((k, i) => [i ? ", " : "", h("a", { onclick: () => ui.select(k.path) }, names.object(k.path))])) : ro("없음")));
  }
  if (n.needs && n.needs.length) vals.push(prop("풀려면 필요한 아이템", h("span", { class: "prop-ro" }, n.needs.map((id) => names.item(id)).join(", ") + (n.consume ? " (넣으면 가방에서 빠짐)" : " (들고 있어야 함)"))));
  // 씬에서 정한 정답. 영어 아이디로 된 정답(Moon, Eye...)은 보이지 않는다
  if (n.answer && !/[A-Za-z]/.test(n.answer)) vals.push(prop("정답", h("span", { class: "prop-ro" }, n.answer)));
  const PUZ = { on_solved: "풀면", on_wrong: "틀리면", on_placed: "아이템을 놓으면" };
  const sceneDo = n.scene_do || [];
  const sceneList = (list) => h("div", { class: "lines acts ro" }, list.map((a) => { const p = actParts(a, names); return h("div", { class: "line act" }, h("div", { class: "line-head" }, h("span", { class: "line-tag" }, p.tag), h("span", { class: "sentence" }, p.text))); }));
  for (const k of ["on_solved", "on_wrong", "on_placed"]) if (keys.includes(k)) {
    const sc = sceneDo.find((e) => e.key === k);
    if (sc && obj[k] === undefined) {
      // 씬에 정해 둔 것을 게임이 쓰고 있다: 보여 주고, 원하면 방 데이터로 옮겨 고친다
      evs.push(group(PUZ[k], h("div", { class: "scene-do" },
        h("p", { class: "sec-help" }, "게임 씬에 정해 둔 동작입니다. 지금 게임은 이것을 씁니다."), sceneList(sc.do),
        h("button", { class: "btn small", onclick: () => { obj[k] = JSON.parse(JSON.stringify(sc.do)); onCh(); renderPanel(); } }, "여기서 고치기"))));
    } else {
      evs.push(group(PUZ[k],
        sc ? h("p", { class: "sec-help" }, `게임 씬에 정해 둔 동작 ${sc.do.length}개 대신 아래 것을 씁니다.`) : null,
        actLines(obj, k, onCh),
        sc ? h("button", { class: "btn link", onclick: () => { delete obj[k]; onCh(); renderPanel(); } }, "씬에 정해 둔 것으로 되돌리기") : null));
    }
  }
  // 편집기에서 고치지 못하는 씬 속 할 일 (입체 그림의 층을 누르면, 열면)
  const fixed = sceneDo.filter((e) => !e.key);
  if (fixed.length) evs.push(group("게임 씬에 정해 둔 것 (여기서 고치지 못함)",
    ...fixed.map((e) => h("div", { class: "fact" }, h("b", {}, sceneEventLabel(e, names.object(n.path))), sceneList(e.do)))));
  if (vals.length || evs.length) {
    const DEV = { pickup: "줍기", puzzle: "퍼즐", socket: "받침대", whenall: "조건 감시", drawer: "서랍" };
    const togglable = evs.length > (fixed.length ? 1 : 0) || keys.includes("when");
    out.append(comp({ key: "device", title: DEV[n.kind] || "장치", locked: "물건의 종류에서 오는 컴포넌트라 뗄 수 없습니다",
      off: togglable && offSet.has("device"), toggle: togglable ? toggle("device") : null },
      keys.includes("when") ? "지켜보는 조건이 모두 맞는 순간 '풀면'을 한 번 실행합니다."
        : n.kind === "drawer" ? "누를 때마다 열리고 닫힙니다. 움직이는 거리와 시간은 게임 씬에서 정한 값이라 여기서는 보기만 합니다. 열고 닫을 때 함께 할 동작(효과음 등)은 클릭 컴포넌트에 넣습니다." : null,
      vals.length ? h("div", { class: "props" }, ...vals) : null, ...evs));
  }

  // 표시 컴포넌트: 언제 보일지
  if (keys.includes("show_if")) {
    if (filled("show_if") || added.has("visible")) {
      out.append(comp({ key: "visible", title: "표시", count: (obj.show_if || []).length ? `조건 ${obj.show_if.length}개` : "",
        off: offSet.has("visible"), toggle: toggle("visible"), remove: detach("visible", "표시", ["show_if", "fade_in", "fade_out"]) },
        "조건이 모두 맞을 때만 보입니다. 조건이 없으면 항상 보입니다.",
        h("div", { class: "ev-row solo" }, h("span", { class: "ev-label" }, "보일 조건"), h("div", { class: "ev-ctl" }, condLines(obj, "show_if", onCh, pill("항상 보임")))),
        h("div", { class: "props" },
          prop("나타나는 시간", numField(obj, "fade_in", onCh), h("span", { class: "f-hint" }, "초")),
          prop("사라지는 시간", numField(obj, "fade_out", onCh), h("span", { class: "f-hint" }, "초")))));
    } else avail.push({ id: "visible", title: "표시", desc: "어떤 조건일 때만 보이게" });
  }

  // 모습 컴포넌트: 조건에 따른 그림, 색, 애니메이션
  if (keys.includes("looks")) {
    const bg = n.name === "BG";
    if (filled("looks") || added.has("look") || bg) {
      out.append(comp({ key: "look", title: "모습", count: (obj.looks || []).length ? `${obj.looks.length}개` : "",
        off: offSet.has("look"), toggle: toggle("look"), remove: bg ? null : detach("look", "모습", ["looks", "blend"]), locked: bg ? "배경 그림이라 뗄 수 없습니다" : null },
        "위에서부터 보고 맞는 첫 번째 모습을 씁니다. 상태마다 다른 그림은 상태 컴포넌트에서 정하는 편이 쉽습니다.",
        bg ? backgroundCard(n, obj, onCh) : null,
        looksEditor(obj, onCh)));
    } else avail.push({ id: "look", title: "모습", desc: "조건에 따라 그림, 색, 애니메이션을 바꿉니다" });
  }

  // 메모 컴포넌트
  if (filled("memo") || added.has("memo")) {
    out.append(comp({ key: "memo", title: "메모", remove: detach("memo", "메모", ["memo"]) }, null,
      h("textarea", { rows: 2, value: obj.memo || "", placeholder: "나만 보는 메모",
        oninput: (e) => { obj.memo = e.target.value; if (!obj.memo) delete obj.memo; onCh(); } })));
  } else avail.push({ id: "memo", title: "메모", desc: "나만 보는 메모" });

  // ＋ 컴포넌트 추가
  if (avail.length) {
    const menu = h("div", { class: "comp-menu", hidden: true }, avail.map((a) => h("button", { class: "comp-menu-item", onclick: () => {
      if (a.add) return a.add();
      added.add(a.id);
      secOpen["c-" + a.id] = true;
      renderPanel();
    } }, h("span", { class: "comp-chip" }, a.title.slice(0, 1)), h("span", { class: "cm-text" }, h("b", {}, a.title + " 컴포넌트"), h("span", {}, a.desc)))));
    out.append(h("div", { class: "comp-add" },
      h("button", { class: "btn comp-add-btn", onclick: () => { menu.hidden = !menu.hidden; } }, "＋ 컴포넌트 추가"), menu));
  }

  // 연결 (컴포넌트가 아니라 이 물건이 무엇과 이어져 있는지 보여 준다)
  out.append(section({ key: "notes", title: "연결된 것", open: false }, null, linksView(n, obj)));

  if (!obj.name && S.justFocusName) setTimeout(() => nameInput.focus(), 0);
  return out;
}

// 배경 그림: 조건 없는 모습 하나를 맨 뒤에 둔다 (다른 모습의 조건이 맞지 않을 때 쓰는 기본 그림)
function backgroundCard(n, obj, onCh) {
  const base = () => (obj.looks || []).find((l) => !(l.if || []).length && !l.tint);
  const anim = (base() || {}).anim || "";
  const cur = (base() || {}).texture || n.texture || "";
  const setLook = (look) => {
    obj.looks = (obj.looks || []).filter((l) => l !== base());
    if (look) obj.looks.push(look);
    if (!obj.looks.length) delete obj.looks;
    onCh(); renderPanel();
  };
  const setTex = (tex) => setLook(tex ? { texture: tex } : null);
  return section({ key: "bg", title: "배경 그림" }, null,
    h("div", { class: "bg-card" },
      anim ? animImg(anim, { class: "bg-thumb" }) : cur ? h("img", { class: "bg-thumb", src: asset(cur), alt: "" }) : h("div", { class: "bg-thumb empty" }, "그림 없음"),
      h("div", { class: "bg-side" },
        h("div", { class: "row" },
          h("button", { class: "btn primary", onclick: () => imageGallery(cur, setTex) }, cur || anim ? "배경 그림 바꾸기" : "배경 그림 넣기"),
          h("button", { class: "btn", title: "비 내리는 창밖처럼 계속 움직이는 배경", onclick: () => pickAnim(anim, (id) => setLook(id ? { anim: id } : null)) }, anim ? `움직이는 배경: ${animName(anim)}` : "움직이는 배경")),
        h("p", { class: "sec-help" }, "배경은 가로 1720, 세로 1080 칸을 덮습니다. 이 비율이 아니면 넘치는 부분은 잘립니다. 화면 오른쪽 200은 게임에서 가방이 놓이는 자리라 배경이 덮지 않습니다."))));
}

function numField(obj, key, onCh) {
  return h("input", { type: "number", step: "0.1", min: 0, class: "num-in", value: obj[key] ?? "", oninput: (e) => {
    const v = parseFloat(e.target.value); if (isNaN(v) || v === 0) delete obj[key]; else obj[key] = v; onCh(); } });
}

// ------------------------------------------------------------------ 누를 때: 경우 목록
// 이벤트 시트(Construct, GDevelop)처럼 '경우' 카드를 위에서부터 늘어놓는다. 카드마다 조건 칸과 동작 칸이 있다.
// 줄은 문장이 아니라 [종류] 대상: 값 으로 짧게 보인다 (words.js 의 condParts, actParts).
// 게임은 위에서부터 보고 조건이 맞는 첫 경우 하나만 실행한다. 조건이 없는 경우는 언제나 맞는다.

const pill = (text, title = "", cls = "") => h("span", { class: "ev-pill" + (cls ? " " + cls : ""), title }, text);

function rulesEditor(obj, onCh, n) {
  const box = h("div", { class: "rules ev-list" });
  const rerender = () => box.replaceWith(rulesEditor(obj, onCh, n));
  obj.rules = obj.rules || [];
  const itemRules = obj.rules.filter((r) => r.item !== undefined);
  const normal = obj.rules.filter((r) => r.item === undefined);
  const commit = (items, norms) => { obj.rules = [...items, ...norms]; if (!obj.rules.length) delete obj.rules; onCh(); rerender(); };
  const hasElse = normal.length && !(normal[normal.length - 1].if || []).length;
  // 조건 있는 경우는 '그 밖에' 바로 위에 넣는다 (아래에 두면 실행되지 않으므로)
  const addNormal = (...rs) => { const list = [...normal]; if (hasElse) list.splice(list.length - 1, 0, ...rs); else list.push(...rs); commit(itemRules, list); };

  let num = 0;
  itemRules.forEach((r, i) => box.append(ruleBlock(r, { kind: "item", num: ++num }, i, itemRules, (list) => commit(list, normal), onCh)));
  let elseSeen = false;
  normal.forEach((r, i) => {
    const hasCond = (r.if || []).length > 0;
    const kind = hasCond ? "cond" : i < normal.length - 1 ? "always-top" : num === 0 && i === 0 ? "always" : "rest";
    const blocked = elseSeen;
    if (!hasCond) elseSeen = true;
    box.append(ruleBlock(r, { kind, num: ++num }, i, normal, (list) => commit(itemRules, list), onCh, blocked));
  });
  if (!obj.rules.length) box.append(h("p", { class: "ev-empty" }, "경우가 없습니다. 눌러도 아무 일도 없습니다."));

  // ＋ 경우: 자주 쓰는 모양을 메뉴 하나에 모은다
  const t = n ? thingOfNode(n.path) || ownerThing(n.path) : null;
  const st = t && !t.builtIn && t.values.length ? t : null;
  const hasState = (v) => normal.some((r) => (r.if || []).length === 1 && (() => { const x = readCond(r.if[0]); return x && x.t.key === st.key && x.value === v && !x.not; })());
  const items = [
    { label: "조건을 골라서", run: () => pickCondition((c, openIt) => { if (openIt) S.justAdded = c; addNormal({ if: [c], do: [] }); }) },
    { label: "아이템을 쓸 때", run: () => commit([...itemRules, { item: "", do: [] }], normal) },
    !hasElse ? { label: normal.length ? "그 밖에 (위의 경우가 모두 아닐 때)" : "항상 (조건 없이)", run: () => commit(itemRules, [...normal, { do: [] }]) } : null,
  ];
  if (st) {
    const nm = thingName(st);
    const missing = st.values.filter((v) => !hasState(v));
    items.push({ sep: true });
    for (const v of missing) items.push({ label: `${nm}: ${v}일 때`, run: () => addNormal({ if: [condFor(st, v)], do: [] }) });
    if (missing.length > 1) items.push({ label: `${nm}: 상태마다 하나씩`, run: () => addNormal(...missing.map((v) => ({ if: [condFor(st, v)], do: [] }))) });
    if (!hasElse) items.push({ label: `누를 때마다 ${nm} 다음 상태로`, hint: `${st.values.join(", ")} 순서로 바뀌고 끝나면 처음으로 돌아갑니다`, run: () => commit(itemRules, [...normal, { do: [actFor(st, "", true)] }]) });
  }
  box.append(h("div", { class: "add-row" }, menuButton(items, "경우 추가", { label: "＋ 경우", cls: "add", left: true })));
  return box;
}

function ruleBlock(r, info, i, list, setList, onCh, blocked = false) {
  const kind = info.kind;
  const block = h("div", { class: "rule ev" + (blocked ? " blocked" : "") });
  const head = h("div", { class: "ev-head" },
    h("span", { class: "ev-num", title: "확인하는 순서" }, String(info.num)),
    h("input", { class: "ev-name", value: r.note || "", placeholder: "이름 없음", title: "나만 보는 이름입니다. 게임에는 나오지 않습니다.",
      oninput: (e) => { r.note = e.target.value; if (!r.note) delete r.note; onCh(); } }),
    menuButton([
      { label: "위로", disabled: i === 0, run: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; setList(list); } },
      { label: "아래로", disabled: i === list.length - 1, run: () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; setList(list); } },
      { label: "복제", run: () => { list.splice(i + 1, 0, JSON.parse(JSON.stringify(r))); setList(list); } },
      { label: "지우기", danger: true, run: () => { list.splice(i, 1); setList(list); } },
    ], "경우 메뉴"));
  block.append(head);
  if (blocked) block.append(h("div", { class: "hint warn" }, "위에 조건 없는 경우가 있어서 실행되지 않습니다."));
  const row = (label, ...body) => h("div", { class: "ev-row" }, h("span", { class: "ev-label" }, label), h("div", { class: "ev-ctl" }, ...body));
  const EMPTY = {
    always: pill("항상", "조건이 없어서 누를 때마다 실행합니다"),
    rest: pill("그 밖에", "위의 경우가 하나도 맞지 않을 때 실행합니다"),
    "always-top": pill("항상", "조건이 없어서 늘 여기서 멈춥니다. 아래 경우는 실행되지 않으니 맨 아래로 옮기세요.", "warn"),
  };
  const wasElse = kind !== "item" && !(r.if || []).length;
  const condCh = () => { onCh(); if (wasElse !== !(r.if || []).length && kind !== "item") setList(list); };
  const conds = condLines(r, "if", condCh, EMPTY[kind] || null, "＋ 조건");
  if (kind === "item") conds.prepend(h("div", { class: "line cond fixed" }, h("div", { class: "line-head" },
    h("span", { class: "line-tag" }, "쓴 아이템"), input({ key: "item", type: "item", emptyLabel: "(고르기)", keepEmpty: true }, r, () => { onCh(); }))));
  block.append(row("조건", conds));
  block.append(row("동작", actLines(r, "do", onCh, "＋ 동작")));
  return block;
}

// ------------------------------------------------------------------ 모습

function looksEditor(obj, onCh) {
  const box = h("div", { class: "rules" });
  const rerender = () => box.replaceWith(looksEditor(obj, onCh));
  const list = obj.looks || [];
  list.forEach((l, i) => {
    const row = (label, ...body) => h("div", { class: "ev-row" }, h("span", { class: "ev-label" }, label), h("div", { class: "ev-ctl" }, ...body));
    const block = h("div", { class: "rule ev" },
      h("div", { class: "ev-head" }, h("span", { class: "ev-num", title: "위에서부터 보고 맞는 첫 모습을 씁니다" }, String(i + 1)), h("span", { class: "spacer" }),
        listTools(list, i, () => { if (!list.length) delete obj.looks; onCh(); rerender(); })),
      row("조건", condLines(l, "if", onCh, pill("항상"), "＋ 조건")),
      row("그림", input({ key: "texture", type: "image", optional: true }, l, onCh)),
      row("애니메이션", input({ key: "anim", type: "anim", optional: true }, l, onCh)),
      row("색", input({ key: "tint", type: "color", optional: true }, l, onCh)));
    box.append(block);
  });
  box.append(h("button", { class: "add", onclick: () => { obj.looks = obj.looks || []; obj.looks.push({ if: [] }); onCh(); rerender(); } }, "＋ 모습 추가"));
  return box;
}

function listTools(list, i, after) {
  return [menuButton([
    { label: "위로 옮기기", disabled: i === 0, run: () => { [list[i - 1], list[i]] = [list[i], list[i - 1]]; after(); } },
    { label: "아래로 옮기기", disabled: i === list.length - 1, run: () => { [list[i + 1], list[i]] = [list[i], list[i + 1]]; after(); } },
    { label: "복제하기", run: () => { list.splice(i + 1, 0, JSON.parse(JSON.stringify(list[i]))); after(); } },
    { label: "지우기", danger: true, run: () => { list.splice(i, 1); after(); } },
  ], "줄 메뉴")];
}

// ------------------------------------------------------------------ 줄: 조건 / 할 일

// 한 줄: [종류] 내용 이 보이고, 누르면 아래에 고치는 칸이 열린다. partsFn() 은 { tag, text }.
function lineItem(dataObj, partsFn, bodyFn, tools, cls) {
  const open = S.open.get(dataObj) ?? (S.justAdded === dataObj);
  const body = h("div", { class: "line-body" });
  const el = h("div", { class: "line " + cls + (open ? " open" : "") },
    h("div", { class: "line-head", onclick: () => {
      const now = !el.classList.contains("open");
      S.open.set(dataObj, now);
      el.classList.toggle("open", now);
      if (now && !body.childElementCount) body.append(bodyFn());
    } }, live(() => partsFn().tag, "line-tag"), live(() => partsFn().text, "sentence"), h("span", { class: "tools", onclick: (e) => e.stopPropagation() }, tools)),
    body);
  if (open) body.append(bodyFn());
  return el;
}

export function condLines(parent, key, onCh, emptyText = null, addLabel = "＋ 조건") {
  const box = h("div", { class: "lines" });
  const rerender = () => box.replaceWith(condLines(parent, key, onCh, emptyText, addLabel));
  const list = parent[key] || [];
  const after = () => { if (!list.length) delete parent[key]; onCh(); rerender(); };
  if (!list.length && emptyText) box.append(typeof emptyText === "string" ? h("div", { class: "empty" }, emptyText) : emptyText);
  list.forEach((c, i) => {
    box.append(lineItem(c, () => condParts(c, names), () => condBody(c, onCh, rerender), listTools(list, i, after), "cond"));
  });
  box.append(h("button", { class: "add", onclick: () => pickCondition((c, open) => {
    if (open) S.justAdded = c;
    parent[key] = parent[key] || [];
    parent[key].push(c);
    onCh(); rerender();
  }) }, addLabel));
  return box;
}

export function actLines(parent, key, onCh, addLabel = "＋ 동작") {
  const box = h("div", { class: "lines acts" });
  const rerender = () => box.replaceWith(actLines(parent, key, onCh, addLabel));
  const list = parent[key] || [];
  const after = () => { onCh(); rerender(); };
  if (!list.length) box.append(h("div", { class: "empty" }, "없음"));
  list.forEach((a, i) => {
    box.append(lineItem(a, () => actParts(a, names), () => actBody(a, onCh, rerender), listTools(list, i, after), "act"));
  });
  box.append(h("button", { class: "add", onclick: () => pickAction((a, open) => {
    if (open) S.justAdded = a;
    parent[key] = parent[key] || [];
    parent[key].push(a);
    onCh(); rerender();
  }) }, addLabel));
  return box;
}

// 종류 바꾸기: 같은 칸(객체)을 새 종류로 갈아 끼운다 (목록 안 위치는 그대로)
function replaceWith(target, fresh) {
  for (const k of Object.keys(target)) delete target[k];
  Object.assign(target, fresh);
}

function condBody(c, onCh, rerender) {
  const t = M.conditionType(c);
  if (readCond(c)) return h("div", {}, stateCondEditor(c, onCh, rerender), otherKind(c, M.CONDITIONS, null, onCh, rerender));
  return h("div", {},
    h("label", { class: "field" }, h("span", {}, "종류"),
      h("select", { onchange: (e) => { replaceWith(c, M.CONDITIONS.find((x) => x.id === e.target.value).make()); S.open.set(c, true); onCh(); rerender(); } },
        M.CONDITIONS.map((x) => h("option", { value: x.id, selected: t && x.id === t.id }, x.label)))),
    t ? typeFields(t, c, onCh, rerender) : h("pre", {}, JSON.stringify(c)));
}

// 물건 상태 줄에서 다른 종류로 바꾸기 (접어 둠)
function otherKind(d, types, groups, onCh, rerender) {
  return h("details", { class: "other-kind" }, h("summary", {}, "다른 종류로 바꾸기"),
    h("select", { onchange: (e) => { if (!e.target.value) return; replaceWith(d, types.find((x) => x.id === e.target.value).make()); S.open.set(d, true); onCh(); rerender(); } },
      h("option", { value: "" }, "(종류 고르기)"),
      groups ? groups.map((g) => h("optgroup", { label: g }, types.filter((x) => x.group === g).map((x) => h("option", { value: x.id }, x.label))))
        : types.map((x) => h("option", { value: x.id }, x.label))));
}

// 할 일 하나를 고치는 칸 (타임라인에서도 쓴다)
export function actionEditor(a, onCh, rerender) { return actBody(a, onCh, rerender); }

function actBody(a, onCh, rerender) {
  const t = M.actionType(a);
  if (t && t.id === "timeline") return h("div", {}, timelineEditor(a, onCh), otherKind(a, M.ACTIONS, M.ACTION_GROUPS, onCh, rerender));
  if (readAct(a)) return h("div", {}, stateActEditor(a, onCh, rerender), otherKind(a, M.ACTIONS, M.ACTION_GROUPS, onCh, rerender));
  return h("div", {},
    h("label", { class: "field" }, h("span", {}, "종류"),
      h("select", { onchange: (e) => { replaceWith(a, M.ACTIONS.find((x) => x.id === e.target.value).make()); S.open.set(a, true); onCh(); rerender(); } },
        M.ACTION_GROUPS.map((g) => h("optgroup", { label: g }, M.ACTIONS.filter((x) => x.group === g).map((x) => h("option", { value: x.id, selected: t && x.id === t.id }, x.label)))))),
    t ? typeFields(t, a, onCh, rerender) : h("pre", {}, JSON.stringify(a)));
}

function typeFields(t, d, onCh, rerender) {
  return t.fields.filter((f) => !f.show || f.show(d)).map((f) => {
    if (f.type === "conditions") return h("div", { class: "sub" }, h("div", { class: "sub-title" }, f.label), condLines(d, f.key, onCh));
    if (f.type === "actions") return h("div", { class: "sub" }, h("div", { class: "sub-title" }, f.label), actLines(d, f.key, onCh));
    if (f.type === "choices") return h("div", { class: "sub" }, h("div", { class: "sub-title" }, f.label), choiceList(d, onCh));
    const needRerender = f.type === "select" || f.type === "state";
    return h("label", { class: "field" + (f.type === "bool" ? " check" : "") }, f.type === "bool" ? null : h("span", {}, f.label),
      input(f, d, () => { onCh(); if (needRerender) rerender(); }), f.type === "bool" ? h("span", {}, f.label) : null);
  });
}

function choiceList(talk, onCh) {
  const box = h("div", { class: "rules" });
  const rerender = () => box.replaceWith(choiceList(talk, onCh));
  const list = talk.choices || [];
  list.forEach((c, i) => {
    box.append(h("div", { class: "rule" },
      h("div", { class: "rule-head" }, h("span", { class: "kw" }, `선택지 ${i + 1}`),
        h("input", { value: c.text || "", placeholder: "버튼 글자 (예: 도와줘)", oninput: (e) => { c.text = e.target.value; onCh(); } }),
        h("span", { class: "spacer" }), h("span", { class: "tools" }, listTools(list, i, () => { if (!list.length) delete talk.choices; onCh(); rerender(); }))),
      h("div", { class: "sub-title" }, "이럴 때만 보인다 (비우면 항상)"), condLines(c, "if", onCh),
      h("div", { class: "then" }, "고르면"), actLines(c, "do", onCh)));
  });
  box.append(h("button", { class: "add", onclick: () => { talk.choices = talk.choices || []; talk.choices.push({ text: "", do: [] }); onCh(); rerender(); } }, "＋ 선택지"));
  return box;
}

// ------------------------------------------------------------------ 입력 칸 하나

// 일어난 일 고르기: 한글 이름으로 보이는 목록 + 새로 만들기 (새로 만들 때는 한글로 적으면 그대로 이름이 된다)
function flagPicker(f, val, set) {
  const NEW = "__new";
  const list = K.flags();
  if (val && !list.includes(val)) list.push(val);
  const opts = list.map((x) => [x, names.flag(x)]).sort((a, b) => a[1].localeCompare(b[1], "ko"));
  const wrap = h("div", { class: "row" });
  const sel = h("select", { onchange: (e) => {
      if (e.target.value === NEW) return typeNew();
      set(e.target.value);
    } },
    h("option", { value: "" }, "(기록 고르기)"),
    opts.map(([v, label]) => h("option", { value: v, selected: v === val }, label)),
    h("option", { value: NEW }, "＋ 새로 만들기…"));
  const typeNew = () => {
    const inp = h("input", { placeholder: "예: 이불 걷음, 편지 읽음", style: { flex: 1 } });
    const ok = () => { const v = inp.value.trim(); if (v) set(v); renderPanel(); };
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") ok(); });
    wrap.replaceChildren(inp, h("button", { onclick: (e) => { e.preventDefault(); ok(); } }, "확인"), h("button", { class: "ghost", onclick: (e) => { e.preventDefault(); renderPanel(); } }, "취소"));
    inp.focus();
  };
  wrap.append(sel);
  return wrap;
}

// 내가 올린 그림 지우기: 어디서든 쓰고 있으면 지우지 않는다. 저장 전이면 바로 빠지고, 저장한 것이면 다음 저장 때 저장소에서 지운다.
function removeUpload(res, redraw) {
  const path = res.slice("res://".length);
  const uses = imageUses(res);
  const what = isSoundFile(res) ? "효과음" : "그림";
  if (uses) return toast(`이 ${what}을 ${uses}곳에서 쓰고 있어서 지울 수 없습니다. 쓰는 곳에서 먼저 다른 ${what}으로 바꾸세요.`, "warn", 7000);
  ask(what + " 지우기", `${josa(names.file(res), "을/를")} 지울까요?`, "지우기", () => {
    const img = S.images[path];
    if (img && img.pending) delete S.images[path];
    else if (img) { img.pending = true; img.remove = true; }
    const g = gameFile().data;
    if (g.names && g.names.files && g.names.files[res]) { delete g.names.files[res]; markDirty(GAME_FILE); }
    hooks.afterChange();
    redraw();
  }, { danger: true });
}

// 그림 고르기: 이름 대신 그림을 보고 고른다
const FOLDER_NAME = { Item: "아이템", Common: "공통", UI: "화면 단추", __uploaded: "내가 올린 그림" };
function imageGallery(current, onPick) {
  const groups = {};
  const uploaded = Object.keys(S.images).map((p) => "res://" + p);
  for (const p of [...new Set([...S.catalog.assets.images, ...uploaded.filter((x) => !isSoundFile(x))])]) {
    if (S.images[p.slice("res://".length)]?.remove) continue;
    const folder = p.startsWith("res://Data/Images/") ? "__uploaded" : p.replace("res://Sprites/", "").split("/")[0];
    (groups[folder] = groups[folder] || []).push(p);
  }
  const folderName = (f) => FOLDER_NAME[f] || (S.catalog.rooms.some((r) => r.id === f) ? names.room(f) : f.match(/^Room0*(\d+)$/) ? f.replace(/^Room0*(\d+)$/, "$1번 방") : "기타");
  const search = h("input", { placeholder: "이름으로 찾기 (예: 열쇠, 커튼)", style: { width: "100%" } });
  const body = h("div", { class: "gallery" });
  let close;
  const draw = () => {
    const q = search.value.trim();
    body.replaceChildren(...Object.entries(groups).sort(([a], [b]) => (a === S.roomId ? -1 : b === S.roomId ? 1 : a.localeCompare(b))).map(([folder, list]) => {
      const shown = list.filter((p) => matchText(names.file(p) + " " + p.split("/").pop(), q));
      if (!shown.length) return "";
      return h("div", {}, h("div", { class: "list-head" }, folderName(folder)),
        h("div", { class: "gallery-grid" }, shown.map((p) => {
          const mine = folder === "__uploaded";
          const del = mine ? h("span", { class: "g-del", role: "button", title: "이 그림 지우기", onclick: (e) => { e.stopPropagation(); removeUpload(p, draw); } }, "✕") : null;
          return h("button", { class: "gallery-item" + (p === current ? " on" : ""), title: names.file(p), onclick: () => { onPick(p); close(); } },
            h("img", { src: asset(p), loading: "lazy", alt: "" }), h("span", {}, names.file(p)), del);
        })));
    }));
  };
  search.addEventListener("input", draw);
  draw();
  close = modal("그림 고르기", h("div", { class: "gallery-wrap" },
    h("div", { class: "row" }, search, h("button", { class: "primary", title: "내 컴퓨터의 그림(PNG, JPG, WEBP)을 올립니다. 저장하면 게임에 들어갑니다.",
      onclick: () => uploadImage((p) => { onPick(p); close(); toast("그림을 올렸습니다. '저장'하면 게임에 들어갑니다 (해 보기에서는 바로 보임).", "good", 6000); }) }, "＋ 내 그림 올리기")),
    body), [
    { label: "그림 없애기", onclick: (c) => { onPick(""); c(); } },
    { label: "닫기", onclick: (c) => c() },
  ]);
}

// ------------------------------------------------------------------ 소리 고르기
// 칸에는 고른 소리 이름과 듣기 단추. 누르면 '내가 올린 효과음'과 '샘플 효과음'을 나눠 보여 주는 창이 열린다.
let playing = null;
export function playSound(p) {
  if (playing) { try { playing.pause(); } catch (_) { /* 이미 멈춤 */ } }
  if (!p) return;
  playing = new Audio(asset(p));
  playing.play().catch(() => toast("이 브라우저에서는 소리를 재생할 수 없습니다.", "warn"));
}
export function soundField(val, set, opt = {}) {
  const missing = val && !soundList().includes(val);
  const btn = h("button", { class: "sound-pick" + (missing ? " bad" : ""), title: "눌러서 소리 고르기", onclick: (e) => { e.preventDefault(); soundPicker(val, (p) => set(p), opt); } },
    val ? (missing ? `${names.file(val)} (파일 없음)` : names.file(val)) : (opt.optional ? "(없음)" : "소리 고르기"));
  const play = h("button", { class: "btn small", title: "들어 보기", disabled: !val || missing, onclick: (e) => { e.preventDefault(); playSound(val); } }, "듣기");
  return h("div", { class: "row sound-field" }, btn, play);
}
const isMine = (p) => p.startsWith("res://" + SOUND_DIR);
function soundGroup(p) {
  if (isMine(p)) return "mine";
  const folder = p.replace("res://Audio/", "").split("/");
  return folder.length > 1 ? folder[0] : "공통";
}
function soundPicker(current, onPick, opt = {}) {
  const search = h("input", { placeholder: "이름으로 찾기 (예: 문, 종소리)", style: { flex: 1 } });
  const body = h("div", { class: "sound-list" });
  const tabs = [["all", "전체"], ["mine", "내가 올린 효과음"], ["sample", "샘플 효과음"]];
  let tab = current && isMine(current) ? "mine" : "all";
  let close;
  const tabBar = h("div", { class: "sound-tabs" });
  const roomLabel = (f) => f === "공통" ? "공통" : S.catalog.rooms.some((r) => r.id === f) ? names.room(f) : f.replace(/^Room0*(\d+)$/, "$1번 방");
  const kindOf = (p) => /(^|\/)BGM_/i.test(p) ? "배경음악" : "";
  const row = (p) => h("div", { class: "sound-row" + (p === current ? " on" : "") },
    h("button", { class: "btn small", title: "들어 보기", onclick: (e) => { e.stopPropagation(); playSound(p); } }, "듣기"),
    h("button", { class: "sound-name", title: p.replace("res://", ""), onclick: () => { playSound(null); onPick(p); close(); } },
      h("span", {}, names.file(p)), kindOf(p) ? h("span", { class: "sound-tag" }, kindOf(p)) : null),
    isMine(p) ? h("button", { class: "btn link danger", title: "이 효과음 지우기", onclick: (e) => { e.stopPropagation(); removeUpload(p, draw); } }, "지우기") : null);
  const draw = () => {
    const q = search.value.trim();
    const all = soundList().filter((p) => matchText(names.file(p) + " " + p.split("/").pop(), q));
    const mine = all.filter(isMine), sample = all.filter((p) => !isMine(p));
    tabBar.replaceChildren(...tabs.map(([id, label]) => h("button", { class: "seg-btn" + (tab === id ? " on" : ""), onclick: () => { tab = id; draw(); } },
      label, h("span", { class: "sound-count" }, String(id === "all" ? all.length : id === "mine" ? mine.length : sample.length)))));
    const out = [];
    if (tab !== "sample") {
      out.push(h("div", { class: "list-head" }, "내가 올린 효과음"));
      out.push(mine.length ? h("div", {}, mine.map(row))
        : h("p", { class: "muted sound-empty" }, q ? "찾는 이름이 없습니다." : "아직 올린 효과음이 없습니다. 위의 '＋ 효과음 올리기'로 내 컴퓨터의 WAV, OGG, MP3 파일을 올리세요."));
    }
    if (tab !== "mine") {
      const groups = {};
      for (const p of sample) (groups[soundGroup(p)] = groups[soundGroup(p)] || []).push(p);
      const order = Object.keys(groups).sort((a, b) => (a === S.roomId ? -1 : b === S.roomId ? 1 : a === "공통" ? -1 : b === "공통" ? 1 : a.localeCompare(b)));
      for (const g of order) out.push(h("details", { class: "sound-group", open: q || g === S.roomId || g === "공통" || order.length === 1 },
        h("summary", {}, `샘플: ${roomLabel(g)}`, h("span", { class: "sound-count" }, String(groups[g].length))), groups[g].map(row)));
      if (!sample.length) out.push(h("p", { class: "muted sound-empty" }, "찾는 이름이 없습니다."));
    }
    body.replaceChildren(...out);
  };
  search.addEventListener("input", draw);
  draw();
  close = modal(opt.music ? "배경음악 고르기" : "효과음 고르기", h("div", { class: "sound-wrap" },
    h("div", { class: "row" }, search, h("button", { class: "primary", title: "내 컴퓨터의 소리(WAV, OGG, MP3)를 올립니다. 여러 개를 한꺼번에 골라도 됩니다. 저장하면 게임에 들어갑니다.",
      onclick: () => uploadSound((list) => {
        toast(`효과음 ${list.length}개를 올렸습니다. '저장'하면 게임에 들어갑니다 (해 보기에서는 바로 들림).`, "good", 6000);
        if (list.length === 1) { onPick(list[0]); close(); } else { tab = "mine"; draw(); }
      }) }, "＋ 효과음 올리기")),
    tabBar, body,
    h("p", { class: "f-hint" }, "샘플 효과음은 게임에 처음부터 들어 있는 소리입니다. 외부에서 받은 소리를 올릴 때는 쓸 수 있는 라이선스인지 확인하세요.")), [
    opt.optional || current ? { label: "소리 없애기", onclick: (cl) => { playSound(null); onPick(""); cl(); } } : null,
    { label: "닫기", onclick: (cl) => { playSound(null); cl(); } },
  ]);
}

export function input(f, d, onCh) {
  const get = () => (f.get ? f.get(d) : d[f.key]);
  const set = (v) => {
    if (f.set) f.set(d, v);
    else if ((v === "" || v === undefined || v === null) && f.optional) delete d[f.key];
    else if (f.type === "bool" && v === f.def) delete d[f.key];
    else d[f.key] = v;
    onCh();
  };
  const val = get();
  const listId = (name, values) => {
    const id = "dl-" + name;
    let dl = document.getElementById(id);
    if (!dl) { dl = h("datalist", { id }); document.body.append(dl); }
    dl.replaceChildren(...values.map((v) => h("option", { value: v })));
    return id;
  };
  const select = (options, emptyLabel) => h("select", { onchange: (e) => set(e.target.value) },
    (f.optional || emptyLabel) ? h("option", { value: "" }, emptyLabel || f.emptyLabel || "(없음)") : null,
    options.map(([v, label]) => h("option", { value: v, selected: v === val }, label)),
    val && !options.some(([v]) => v === val) ? h("option", { value: val, selected: true }, `${val} (없음!)`) : null);

  switch (f.type) {
    case "bool": return h("input", { type: "checkbox", checked: val === undefined ? f.def : !!val, onchange: (e) => set(e.target.checked) });
    case "int": return h("input", { type: "number", step: 1, min: f.min, value: val ?? f.def ?? 0, oninput: (e) => set(parseInt(e.target.value || "0", 10)) });
    case "float": return h("input", { type: "number", step: 0.1, value: val ?? f.def ?? 0, oninput: (e) => { const v = parseFloat(e.target.value); set(isNaN(v) ? (f.def ?? 0) : v); } });
    case "multiline": return h("textarea", { rows: f.rows || 3, value: val ?? "", oninput: (e) => set(e.target.value) });
    case "lines": return h("textarea", { rows: 4, value: (val || []).join("\n"), placeholder: "한 줄에 하나씩", oninput: (e) => set(e.target.value.split("\n")) });
    case "flag": return flagPicker(f, val, set);
    case "number": return h("input", { list: listId("numbers", K.numbers()), value: val ?? "", placeholder: "예: 동전", oninput: (e) => set(e.target.value.trim()) });
    case "noteTitle": return h("input", { list: listId("notes", K.notes()), value: val ?? "", oninput: (e) => set(e.target.value) });
    case "state": return select(Object.keys(K.states()).map((s) => [s, thingByState(s) ? thingName(thingByState(s)) : s]), "(물건 고르기)");
    case "stateValue": {
      const st = K.states()[d[f.stateKey]];
      return st ? select(st.map((s) => [s, s]), "(상태 고르기)") : h("input", { value: val ?? "", placeholder: "먼저 물건을 고르세요", oninput: (e) => set(e.target.value) });
    }
    case "item": {
      const sel = select(S.catalog.items.map((i) => [i.id, names.item(i.id)]), f.emptyLabel || (f.optional ? "(없음)" : "(아이템 고르기)"));
      return sel;
    }
    case "room": return select(S.catalog.rooms.map((r) => [r.id, names.room(r.id)]), "(방 고르기)");
    case "collectible": return select((gameFile().data.collectibles || []).map((c) => [c.id, c.title || c.id]), "(수집품 고르기. 목록은 '아이템, 힌트, 업적' 화면에)");
    case "achievement": return select((gameFile().data.achievements || []).map((a) => [a.id, a.title || a.id]), "(업적 고르기. 목록은 '아이템, 힌트, 업적' 화면에)");
    case "timerName": return h("input", { list: listId("timers", K.timers()), value: val ?? "", placeholder: "타이머 이름", oninput: (e) => set(e.target.value.trim()) });
    case "closeup": return select(catRoom().views.filter((v) => v.closeup).map((v) => [v.name, names.closeup(v.name)]), "(크게 볼 화면 고르기)");
    case "node": {
      const nodes = allNodes().filter((n) => n.rect && n.kind !== "group");
      return select(nodes.map((n) => [f.byName ? n.name : n.path, names.object(n.path)]), f.optional ? "(화면 전체)" : "(물건 고르기)");
    }
    case "sound": return soundField(val, (v) => set(v), { optional: f.optional, music: f.key === "music" });
    case "video": return select(S.catalog.assets.videos.map((p) => [p, names.file(p)]), "(동영상 고르기)");
    case "anim": return animField(val, (v) => set(v));
    case "scene": return sceneField(val, (v) => set(v));
    case "image": {
      const wrap = h("div", { class: "image-pick" });
      const prev = h("img", { class: "mini", src: val ? asset(val) : "", hidden: !val });
      const btn = h("button", { onclick: (e) => { e.preventDefault(); imageGallery(get(), (p) => { set(p); prev.src = p ? asset(p) : ""; prev.hidden = !p; btn.textContent = p ? names.file(p) + " (바꾸기)" : "그림 고르기"; }); } },
        val ? names.file(val) + " (바꾸기)" : "그림 고르기");
      wrap.append(btn, prev);
      return wrap;
    }
    case "color": {
      const hex = (val || "#ffffff").slice(0, 7);
      return h("div", { class: "row" }, h("input", { type: "color", value: hex, oninput: (e) => set(e.target.value) }),
        f.optional && val ? h("button", { class: "icon", title: "원래 색으로", onclick: () => set("") }, "✕") : null);
    }
    case "vec2": {
      const v = val || [0, 0];
      const upd = (i, x) => { const n = [...(get() || [0, 0])]; n[i] = parseFloat(x) || 0; set(n); };
      return h("div", { class: "row" },
        h("input", { type: "number", value: v[0], oninput: (e) => upd(0, e.target.value) }),
        h("input", { type: "number", value: v[1], oninput: (e) => upd(1, e.target.value) }));
    }
    case "select": return select(f.options, null);
    default: return h("input", { value: val ?? "", oninput: (e) => set(e.target.value) });
  }
}

// ------------------------------------------------------------------ 연결된 것

function linksView(n, obj) {
  const changes = [];
  objectActions(obj, (a) => {
    const t = M.actionType(a);
    if (!t) return;
    if (["state", "set", "unset", "toggle", "give", "take", "numberAdd", "numberSet", "go", "note"].includes(t.id)) changes.push(actSentence(a, names));
  });
  const myState = obj.states ? stateNameOf(obj) : null;
  const reads = new Set();
  objectConditions(obj, (c) => { if (c.flag) reads.add("flag:" + c.flag); if (c.state) reads.add("state:" + c.state); });
  if (myState) reads.add("state:" + myState);
  const affectedBy = [];
  const affects = [];
  for (const d of allRoomData()) for (const o of d.objects || []) {
    if (d.room === S.roomId && o.node === n.path) continue;
    const label = `${d.room === S.roomId ? "" : d.room + " > "}${o.name || o.node.split("/").pop()}`;
    let by = false, to = false;
    objectActions(o, (a) => {
      if ((a.state && reads.has("state:" + a.state)) || ["set", "unset", "toggle"].some((k) => a[k] && !("number" in a) && reads.has("flag:" + a[k]))) by = true;
    });
    const mine = new Set();
    objectActions(obj, (a) => { if (a.state && M.actionType(a).id === "state") mine.add("state:" + a.state); for (const k of ["set", "unset", "toggle"]) if (a[k] && !("number" in a)) mine.add("flag:" + a[k]); });
    objectConditions(o, (c) => { if ((c.state && mine.has("state:" + c.state)) || (c.flag && mine.has("flag:" + c.flag))) to = true; });
    const go = () => { if (d.room !== S.roomId) ui.selectRoom(d.room, false); ui.select(o.node); };
    if (by) affectedBy.push(h("a", { class: "link-chip", onclick: go }, label));
    if (to) affects.push(h("a", { class: "link-chip", onclick: go }, label));
  }
  return h("div", { class: "links" },
    h("div", {}, h("b", {}, "이 물건이 하는 일: "), changes.length ? h("ul", {}, changes.map((c) => h("li", {}, c))) : h("span", { class: "muted" }, "없음")),
    h("div", {}, h("b", {}, "이 물건 때문에 바뀌는 것: "), affects.length ? affects : h("span", { class: "muted" }, "없음")),
    h("div", {}, h("b", {}, "이 물건을 바꾸는 것: "), affectedBy.length ? affectedBy : h("span", { class: "muted" }, "없음")));
}

// 이름 칸을 누르면 글 전체가 골라져서 바로 새 이름을 칠 수 있다
if (typeof document !== "undefined") {
  document.addEventListener("focusin", (e) => {
    const el = e.target;
    if (el && el.matches && el.matches("input.name-input, input.sd-name")) setTimeout(() => { if (document.activeElement === el) el.select(); }, 0);
  });
}

animHooks.pickImage = (cur, onPick) => imageGallery(cur, onPick);
