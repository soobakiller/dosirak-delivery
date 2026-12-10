import { useState, useEffect, useRef, useMemo } from "react";
import { db } from "./firebase";
import { collection, doc, onSnapshot } from "firebase/firestore";
import {
  ETC_ID,
  ISSUE_REASONS,
  GUIDE_HEADINGS,
  DEFAULT_VOLUNTEER_GUIDE,
  buildingLabel,
  getActiveRooms,
  getMealCounts,
  getProgress,
  getRoomMealCount,
  hasRoomHighlight,
  updateRoom,
  saveBuildingField,
} from "./shared";

const SIZE_KEY = "dosirak-font-size";

function readSavedSize() {
  try {
    const saved = localStorage.getItem(SIZE_KEY);
    return ["1", "2", "3"].includes(saved) ? saved : "1";
  } catch {
    return "1";
  }
}

function useFirestoreDoc(path, fallback) {
  const [value, setValue] = useState(fallback);

  useEffect(() => {
    const unsubscribe = onSnapshot(doc(db, ...path), (snap) => {
      setValue(snap.exists() ? snap.data() : fallback);
    });
    return () => unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path.join("/")]);

  return value;
}

function Toast({ toast }) {
  if (!toast) return null;
  return (
    <div className={`toast ${toast.type || ""}`} role="status">
      <span>{toast.message}</span>
    </div>
  );
}

function App() {
  const [buildingDocs, setBuildingDocs] = useState({});
  const [loaded, setLoaded] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [size, setSize] = useState(readSavedSize);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);

  const noticeDoc = useFirestoreDoc(["notice", "all"], {});
  const guideDoc = useFirestoreDoc(["settings", "volunteerGuide"], {});
  const listDoc = useFirestoreDoc(["settings", "buildings"], {});
  const hiddenDoc = useFirestoreDoc(["settings", "buildingHidden"], {});

  const globalNotice = (noticeDoc.message || "").trim();
  const guide = guideDoc.content || DEFAULT_VOLUNTEER_GUIDE;

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "buildings"), (snap) => {
      const next = {};
      snap.forEach((d) => {
        next[d.id] = d.data();
      });
      setBuildingDocs(next);
      setLoaded(true);
    });
    return () => unsubscribe();
  }, []);

  // 글자 크기
  useEffect(() => {
    document.documentElement.dataset.size = size;
    try {
      localStorage.setItem(SIZE_KEY, size);
    } catch {
      // 저장 실패해도 화면은 그대로 동작
    }
    return () => {
      delete document.documentElement.dataset.size;
    };
  }, [size]);

  // 휴대폰 뒤로가기 버튼 → 동 목록으로
  useEffect(() => {
    window.history.replaceState({ home: true }, "");
    const onPop = () => setSelectedId(null);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  function showToast(message, type = "") {
    setToast({ message, type });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }

  const hidden = useMemo(() => hiddenDoc.hidden || [], [hiddenDoc]);

  const visibleIds = useMemo(() => {
    const ids = (listDoc.list || []).filter(
      (id) => !hidden.includes(id) && id !== ETC_ID
    );
    const etc = buildingDocs[ETC_ID];
    if (
      etc &&
      !hidden.includes(ETC_ID) &&
      getActiveRooms(etc.rooms).length > 0
    ) {
      ids.push(ETC_ID);
    }
    return ids;
  }, [listDoc, hidden, buildingDocs]);

  function openBuilding(id) {
    window.history.pushState({ building: id }, "");
    setSelectedId(id);
    window.scrollTo(0, 0);
  }

  const sizeControl = (
    <div className="v-size" role="group" aria-label="글자 크기">
      {[
        ["1", "가"],
        ["2", "가+"],
        ["3", "가++"],
      ].map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={size === value}
          aria-label={`글자 크기 ${label}`}
          onClick={() => setSize(value)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (selectedId) {
    return (
      <>
        <BuildingView
          id={selectedId}
          data={buildingDocs[selectedId]}
          sizeControl={sizeControl}
          onBack={() => window.history.back()}
          showToast={showToast}
        />
        <Toast toast={toast} />
      </>
    );
  }

  return (
    <div className="v-page">
      <div className="v-topbar">
        <div className="v-org">고양시흰돌종합사회복지관</div>
        {sizeControl}
      </div>

      <h1 className="v-title">🍱 도시락 배달 봉사</h1>

      <button
        type="button"
        className="v-guide-toggle"
        aria-expanded={isGuideOpen}
        onClick={() => setIsGuideOpen((prev) => !prev)}
      >
        <span>📖 사용 방법 보기</span>
        <span aria-hidden="true">{isGuideOpen ? "▲ 접기" : "▼ 펼치기"}</span>
      </button>

      {isGuideOpen && (
        <div className="v-guide">
          {guide.split("\n").map((line, index) =>
            GUIDE_HEADINGS.includes(line.trim()) ? (
              <div key={index} className="heading">
                {line}
              </div>
            ) : (
              <div key={index} style={{ minHeight: line ? undefined : 8 }}>
                {line}
              </div>
            )
          )}
        </div>
      )}

      {globalNotice && (
        <div className="v-notice">
          <b>📢 오늘의 공지</b>
          {globalNotice}
        </div>
      )}

      <div className="v-section-title">배달할 동을 눌러 주세요</div>

      {!loaded && <div className="v-empty">불러오는 중...</div>}

      {visibleIds.map((id) => {
        const progress = getProgress(buildingDocs[id]?.rooms);
        const isDone = progress.total > 0 && progress.done >= progress.total;
        const percent = progress.total
          ? Math.round((progress.done / progress.total) * 100)
          : 0;

        return (
          <button
            key={id}
            type="button"
            className={`v-building ${isDone ? "done" : ""} ${
              id === ETC_ID ? "etc" : ""
            }`}
            onClick={() => openBuilding(id)}
          >
            <span className="name">
              {isDone && "✓ "}
              {buildingLabel(id)}
            </span>
            <span className="count">
              {isDone
                ? "배달 완료"
                : `${progress.done} / ${progress.total}개`}
            </span>
            <span className={`bar ${isDone ? "done" : ""}`}>
              <span style={{ width: `${percent}%` }} />
            </span>
          </button>
        );
      })}

      <Toast toast={toast} />
    </div>
  );
}

function BuildingView({ id, data, sizeControl, onBack, showToast }) {
  const [pending, setPending] = useState({});
  const [issueRoom, setIssueRoom] = useState(null);
  const [memoDraft, setMemoDraft] = useState(null);
  const [memoStatus, setMemoStatus] = useState("");
  const memoTimer = useRef(null);

  useEffect(() => () => clearTimeout(memoTimer.current), []);

  const rooms = getActiveRooms(data?.rooms).map((room) =>
    pending[room.id] ? { ...room, ...pending[room.id] } : room
  );
  const progress = getProgress(rooms);
  const meals = getMealCounts(rooms);
  const percent = progress.total
    ? Math.round((progress.done / progress.total) * 100)
    : 0;
  const isDone = progress.total > 0 && progress.done >= progress.total;
  const notice = (data?.notice || "").trim();
  const serverMemo = data?.deliveryMemo || "";
  const memoValue = memoDraft ?? serverMemo;

  async function saveRoom(room, patch) {
    setPending((prev) => ({
      ...prev,
      [room.id]: { ...prev[room.id], ...patch },
    }));

    try {
      await updateRoom(id, room.id, patch);
    } catch (error) {
      console.error(error);
      showToast(
        "저장되지 않았어요. 인터넷 연결을 확인하고 다시 눌러 주세요.",
        "error"
      );
    } finally {
      setPending((prev) => {
        const next = { ...prev };
        delete next[room.id];
        return next;
      });
    }
  }

  function toggleDone(room) {
    saveRoom(room, { checked: !room.checked });
    if (!room.checked) {
      showToast(`✓ ${room.room} 배달 완료`);
    }
  }

  function handleMemoChange(value) {
    setMemoDraft(value);
    setMemoStatus("저장 중...");
    clearTimeout(memoTimer.current);

    memoTimer.current = setTimeout(async () => {
      try {
        await saveBuildingField(id, { deliveryMemo: value });
        setMemoStatus("✓ 자동 저장됨");
        setMemoDraft((current) => (current === value ? null : current));
      } catch (error) {
        console.error(error);
        setMemoStatus("저장 실패 - 인터넷 연결을 확인해 주세요");
      }
    }, 700);
  }

  return (
    <div className="v-page">
      <div className="v-sticky">
        <div className="v-sticky-row">
          <button type="button" className="v-back" onClick={onBack}>
            ← 동 목록
          </button>
          <h1>{buildingLabel(id)}</h1>
        </div>

        <div className="v-progress-text">
          <span>
            {isDone ? "🎉 모두 배달했어요" : "배달 완료"}
          </span>
          <span>
            <strong>{progress.done}</strong> / {progress.total}개
          </span>
        </div>
        <div className={`bar ${isDone ? "done" : ""}`}>
          <span style={{ width: `${percent}%` }} />
        </div>
        <div className="v-meals">
          <span>🍱 도시락 {meals.lunch}</span>
          <span>🥣 국 {meals.soup}</span>
          <span>🌱 로하스밀 {meals.lohas}</span>
        </div>
      </div>

      <div className="v-size-row">
        <span>글자 크기</span>
        {sizeControl}
      </div>

      {notice && (
        <div className="v-notice">
          <b>📢 {buildingLabel(id)} 공지</b>
          {notice}
        </div>
      )}

      {!data && <div className="v-empty">불러오는 중...</div>}
      {data && rooms.length === 0 && (
        <div className="v-empty">오늘 배달할 집이 없습니다.</div>
      )}

      {rooms.map((room) =>
        room.checked ? (
          <div key={room.id} className="v-room checked">
            <div className="v-room-checked-row">
              <span className="mark" aria-hidden="true">
                ✓
              </span>
              <span className="label">
                {room.room}
                <small>
                  배달 완료
                  {getRoomMealCount(room) > 1 &&
                    ` · ${getRoomMealCount(room)}개`}
                  {room.issue && " · ⚠️ 문제 표시됨"}
                </small>
              </span>
              <button
                type="button"
                className="v-undo-btn"
                onClick={() => toggleDone(room)}
              >
                완료 취소
              </button>
            </div>
          </div>
        ) : (
          <RoomCard
            key={room.id}
            room={room}
            onDone={() => toggleDone(room)}
            onIssue={() => setIssueRoom(room)}
          />
        )
      )}

      <div className="v-memo">
        <label htmlFor="delivery-memo">📝 배달 특이사항 메모</label>
        <p>담당자에게 전할 내용을 적어 주세요. 자동으로 저장됩니다.</p>
        <textarea
          id="delivery-memo"
          value={memoValue}
          placeholder="예: 1203호 문 앞에 두고 왔어요"
          onChange={(e) => handleMemoChange(e.target.value)}
        />
        <div
          className={`status ${memoStatus.startsWith("저장 실패") ? "error" : ""}`}
        >
          {memoStatus}
        </div>
      </div>

      {issueRoom && (
        <IssueSheet
          room={rooms.find((r) => r.id === issueRoom.id) || issueRoom}
          onClose={() => setIssueRoom(null)}
          onSave={(patch) => {
            const target =
              rooms.find((r) => r.id === issueRoom.id) || issueRoom;
            saveRoom(target, patch);
            setIssueRoom(null);
          }}
        />
      )}
    </div>
  );
}

function RoomCard({ room, onDone, onIssue }) {
  const meal = getRoomMealCount(room);
  const special = hasRoomHighlight(room);

  return (
    <div
      className={`v-room ${room.issue ? "issue" : special ? "special" : ""}`}
    >
      <div className="v-room-name">{room.room}</div>

      {(special || room.issue) && (
        <div className="badges">
          {meal > 1 && <span className="badge blue">🍱 {meal}개 (2인분)</span>}
          {room.soupExcluded && <span className="badge">🥣 국 빼기</span>}
          {room.lohasExcluded && (
            <span className="badge">🌱 로하스밀 빼기</span>
          )}
          {room.specialRequest && (
            <span className="badge purple">⭐ {room.specialRequest}</span>
          )}
        </div>
      )}

      {room.memo && <div className="v-room-memo">📝 {room.memo}</div>}

      {room.issue && (
        <div className="v-issue-info">
          ⚠️ 문제: {room.issueReason || "확인 필요"}
          {room.issueNote ? ` - ${room.issueNote}` : ""}
        </div>
      )}

      <div className="v-actions">
        <button type="button" className="v-done-btn" onClick={onDone}>
          ✅ 배달 완료
        </button>
        <button type="button" className="v-issue-btn" onClick={onIssue}>
          {room.issue ? "⚠️ 문제 수정" : "⚠️ 문제 있음"}
        </button>
      </div>
    </div>
  );
}

function IssueSheet({ room, onClose, onSave }) {
  const [reason, setReason] = useState(room.issueReason || "");
  const [note, setNote] = useState(room.issueNote || "");

  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true">
        <h2>{room.room}</h2>
        <div className="sub">어떤 문제가 있었나요? 하나를 눌러 주세요.</div>

        <div className="reason-list">
          {ISSUE_REASONS.map((r) => (
            <button
              key={r}
              type="button"
              aria-pressed={reason === r}
              onClick={() => setReason(r)}
            >
              {reason === r ? "● " : "○ "}
              {r}
            </button>
          ))}
        </div>

        <label className="sheet-label" htmlFor="issue-note">
          자세한 내용 (적지 않아도 됩니다)
        </label>
        <textarea
          id="issue-note"
          value={note}
          placeholder="예: 두 번 눌렀는데 안 계심"
          onChange={(e) => setNote(e.target.value)}
          style={{ minHeight: 80 }}
        />

        <div className="sheet-actions">
          <button
            type="button"
            className="btn-primary-red"
            disabled={!reason}
            onClick={() =>
              onSave({ issue: true, issueReason: reason, issueNote: note.trim() })
            }
          >
            {reason ? "문제 알리기" : "위에서 문제를 골라 주세요"}
          </button>
          {room.issue && (
            <button
              type="button"
              className="btn-outline-green"
              onClick={() =>
                onSave({ issue: false, issueReason: "", issueNote: "" })
              }
            >
              문제 해결됨 (표시 지우기)
            </button>
          )}
          <button type="button" className="btn-outline" onClick={onClose}>
            닫기
          </button>
        </div>
      </div>
    </div>
  );
}

export default App;
