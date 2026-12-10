import { useState, useEffect, useMemo, useRef } from "react";
import { db } from "./firebase";
import { collection, doc, onSnapshot } from "firebase/firestore";
import { ETC_ID } from "./shared";
import LiveBoard from "./admin/LiveBoard";
import RoomManager from "./admin/RoomManager";
import SettingsTab from "./admin/SettingsTab";
import RoomEditor from "./admin/RoomEditor";
import RoomSearch from "./admin/RoomSearch";
import PrintTab from "./admin/PrintTab";
import "./admin/admin.css";

const LOGIN_KEY = "dosirak-admin-ok";

const TABS = [
  ["board", "📊 현황판"],
  ["rooms", "🏢 동·호수 관리"],
  ["etc", "📦 기타동"],
  ["print", "🖨 인쇄"],
  ["settings", "⚙ 설정"],
];

function sortIds(ids) {
  return [...ids].sort((a, b) =>
    a.localeCompare(b, "ko", { numeric: true })
  );
}

function readLogin() {
  try {
    return sessionStorage.getItem(LOGIN_KEY) === "1";
  } catch {
    return false;
  }
}

function Admin() {
  const [isLoggedIn, setIsLoggedIn] = useState(readLogin);
  const [password, setPassword] = useState("");
  const [tab, setTab] = useState("board");
  const [selectedId, setSelectedId] = useState(null);
  const [editing, setEditing] = useState(null); // { buildingId, roomId }
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const [buildingDocs, setBuildingDocs] = useState({});
  const [lastUpdate, setLastUpdate] = useState(null);
  const [settings, setSettings] = useState({
    list: [],
    hidden: [],
    notice: "",
    guide: null,
    password: null,
    passwordLoaded: false,
  });

  useEffect(() => {
    const unsubs = [
      onSnapshot(collection(db, "buildings"), (snap) => {
        const next = {};
        snap.forEach((d) => {
          next[d.id] = d.data();
        });
        setBuildingDocs(next);
        setLastUpdate(new Date());
      }),
      onSnapshot(doc(db, "settings", "buildings"), (snap) =>
        setSettings((s) => ({ ...s, list: snap.data()?.list || [] }))
      ),
      onSnapshot(doc(db, "settings", "buildingHidden"), (snap) =>
        setSettings((s) => ({ ...s, hidden: snap.data()?.hidden || [] }))
      ),
      onSnapshot(doc(db, "notice", "all"), (snap) =>
        setSettings((s) => ({ ...s, notice: snap.data()?.message || "" }))
      ),
      onSnapshot(doc(db, "settings", "volunteerGuide"), (snap) =>
        setSettings((s) => ({ ...s, guide: snap.data()?.content || null }))
      ),
      onSnapshot(doc(db, "settings", "admin"), (snap) =>
        setSettings((s) => ({
          ...s,
          password: snap.data()?.password ?? "1234",
          passwordLoaded: true,
        }))
      ),
    ];
    return () => unsubs.forEach((fn) => fn());
  }, []);

  // 휴대폰 뒤로가기 → 이전 탭
  useEffect(() => {
    window.history.replaceState({ tab: "board" }, "");
    const onPop = (event) => {
      setEditing(null);
      if (event.state?.tab) setTab(event.state.tab);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  function showToast(message, options = {}) {
    setToast({ message, ...options });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(
      () => setToast(null),
      options.action ? 7000 : 3500
    );
  }

  const allIds = useMemo(() => sortIds(settings.list), [settings.list]);
  const visibleIds = useMemo(
    () =>
      allIds.filter(
        (id) => !settings.hidden.includes(id) && id !== ETC_ID
      ),
    [allIds, settings.hidden]
  );

  // 현황판에 표시할 동 (기타동은 호수가 있을 때만)
  const boardIds = useMemo(() => {
    const ids = [...visibleIds];
    const etc = buildingDocs[ETC_ID];
    if (etc && !settings.hidden.includes(ETC_ID) && (etc.rooms || []).length) {
      ids.push(ETC_ID);
    }
    return ids;
  }, [visibleIds, buildingDocs, settings.hidden]);

  const currentId =
    selectedId && visibleIds.includes(selectedId)
      ? selectedId
      : visibleIds[0] || null;

  function goTab(next) {
    setSearch("");
    if (next === tab) return;
    window.history.pushState({ tab: next }, "");
    setTab(next);
    window.scrollTo(0, 0);
  }

  function openBuildingManager(id) {
    if (id === ETC_ID) {
      goTab("etc");
    } else {
      setSelectedId(id);
      goTab("rooms");
    }
  }

  function handleLogin() {
    if (!settings.passwordLoaded) return;
    if (password === settings.password) {
      try {
        sessionStorage.setItem(LOGIN_KEY, "1");
      } catch {
        // 무시
      }
      setIsLoggedIn(true);
    } else {
      alert("비밀번호가 틀렸습니다.");
    }
  }

  if (!isLoggedIn) {
    return (
      <div className="a-login">
        <h2>관리자 로그인</h2>
        <input
          type="password"
          placeholder="비밀번호"
          value={password}
          autoFocus
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") handleLogin();
          }}
        />
        <button
          type="button"
          className="a-btn primary"
          onClick={handleLogin}
          disabled={!settings.passwordLoaded}
        >
          {settings.passwordLoaded ? "로그인" : "불러오는 중..."}
        </button>
      </div>
    );
  }

  const editingRoom =
    editing &&
    (buildingDocs[editing.buildingId]?.rooms || []).find(
      (room) => room.id === editing.roomId
    );

  return (
    <div className={`a-page ${tab === "board" || tab === "print" ? "wide" : ""}`}>
      <header className="a-header">
        <h1>⚙ 관리자</h1>
        <nav className="a-tabs">
          {TABS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-current={tab === key ? "page" : undefined}
              onClick={() => goTab(key)}
            >
              {label}
            </button>
          ))}
        </nav>
        <div className="a-search">
          <span aria-hidden="true">🔍</span>
          <input
            type="search"
            inputMode="search"
            value={search}
            placeholder="호수 검색 (예: 102)"
            aria-label="호수 검색"
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") setSearch("");
            }}
          />
          {search && (
            <button type="button" aria-label="검색 지우기" onClick={() => setSearch("")}>
              ✕
            </button>
          )}
        </div>
      </header>

      {search.trim() && (
        <RoomSearch
          query={search}
          buildingDocs={buildingDocs}
          hiddenIds={settings.hidden}
          onOpen={(buildingId, roomId) => setEditing({ buildingId, roomId })}
        />
      )}

      {!search.trim() && tab === "board" && (
        <LiveBoard
          ids={boardIds}
          allIds={[...allIds, ETC_ID]}
          buildingDocs={buildingDocs}
          lastUpdate={lastUpdate}
          onOpenRoom={(buildingId, roomId) =>
            setEditing({ buildingId, roomId })
          }
          onOpenBuilding={openBuildingManager}
          showToast={showToast}
        />
      )}

      {!search.trim() && tab === "rooms" && (
        <RoomManager
          key={currentId || "none"}
          buildingId={currentId}
          data={currentId ? buildingDocs[currentId] : null}
          buildingIds={visibleIds}
          allIds={allIds}
          onSelectBuilding={setSelectedId}
          onOpenRoom={(roomId) =>
            setEditing({ buildingId: currentId, roomId })
          }
          showToast={showToast}
        />
      )}

      {!search.trim() && tab === "etc" && (
        <RoomManager
          key={ETC_ID}
          buildingId={ETC_ID}
          isEtc
          data={buildingDocs[ETC_ID]}
          onOpenRoom={(roomId) =>
            setEditing({ buildingId: ETC_ID, roomId })
          }
          showToast={showToast}
        />
      )}

      {!search.trim() && tab === "print" && (
        <PrintTab ids={boardIds} buildingDocs={buildingDocs} />
      )}

      {!search.trim() && tab === "settings" && (
        <SettingsTab
          settings={settings}
          buildingDocs={buildingDocs}
          showToast={showToast}
        />
      )}

      {editing && editingRoom && (
        <RoomEditor
          key={`${editing.buildingId}-${editing.roomId}`}
          buildingId={editing.buildingId}
          room={editingRoom}
          allRooms={buildingDocs[editing.buildingId]?.rooms || []}
          onClose={() => setEditing(null)}
          showToast={showToast}
        />
      )}

      {toast && (
        <div className={`toast ${toast.type || ""}`} role="status">
          <span>{toast.message}</span>
          {toast.action && (
            <button
              type="button"
              onClick={() => {
                toast.action.run();
                setToast(null);
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default Admin;
