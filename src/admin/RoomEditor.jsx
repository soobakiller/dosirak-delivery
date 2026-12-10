import { useState, useEffect, useRef } from "react";
import {
  SPECIAL_REQUESTS,
  buildingLabel,
  getRoomMealCount,
  normalizeRoom,
  updateRoom,
  removeRoom,
  addRooms,
} from "../shared";

export default function RoomEditor({
  buildingId,
  room: rawRoom,
  allRooms,
  onClose,
  showToast,
}) {
  const room = normalizeRoom(rawRoom);
  const [name, setName] = useState(room.room);
  const [memoDraft, setMemoDraft] = useState(null);
  const [status, setStatus] = useState("");
  const memoTimer = useRef(null);
  const latestMemo = useRef(null);

  const memoValue = memoDraft ?? (room.memo || "");

  // 닫힐 때 입력 중이던 메모 바로 저장
  useEffect(() => {
    return () => {
      clearTimeout(memoTimer.current);
      if (latestMemo.current !== null) {
        updateRoom(buildingId, rawRoom.id, { memo: latestMemo.current }).catch(
          console.error
        );
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save(patch, message = "✓ 저장됨") {
    setStatus("저장 중...");
    try {
      await updateRoom(buildingId, room.id, patch);
      setStatus(message);
      return true;
    } catch (error) {
      console.error(error);
      setStatus("⚠ 저장 실패 - 다시 눌러 주세요");
      return false;
    }
  }

  function handleMemo(value) {
    setMemoDraft(value);
    latestMemo.current = value;
    setStatus("저장 중...");
    clearTimeout(memoTimer.current);
    memoTimer.current = setTimeout(async () => {
      const ok = await save({ memo: value });
      if (ok && latestMemo.current === value) {
        latestMemo.current = null;
        setMemoDraft(null);
      }
    }, 700);
  }

  async function handleRename() {
    const next = name.trim();
    if (!next || next === room.room) {
      setName(room.room);
      return;
    }
    const duplicate = allRooms.some(
      (r) => r.id !== room.id && String(r.room).trim() === next
    );
    if (duplicate) {
      alert(`${next}은(는) 이미 있습니다.`);
      setName(room.room);
      return;
    }
    await save({ room: next }, `✓ ${next}(으)로 바꿨습니다`);
  }

  async function handleDelete() {
    if (!window.confirm(`${buildingLabel(buildingId)} ${room.room}을(를) 삭제할까요?`)) {
      return;
    }
    clearTimeout(memoTimer.current);
    const snapshot = { ...room, memo: memoValue };
    latestMemo.current = null;

    try {
      await removeRoom(buildingId, room.id);
      onClose();
      showToast(`${room.room} 삭제됨`, {
        action: {
          label: "되돌리기",
          run: () =>
            addRooms(buildingId, [snapshot])
              .then(() => showToast(`${room.room} 되살렸습니다.`))
              .catch(() =>
                showToast("되돌리기에 실패했습니다.", { type: "error" })
              ),
        },
      });
    } catch (error) {
      console.error(error);
      setStatus("⚠ 삭제 실패");
    }
  }

  const toggles = [
    {
      key: "soupExcluded",
      label: "🥣 국 빼기",
      on: room.soupExcluded,
      patch: { soupExcluded: !room.soupExcluded },
    },
    {
      key: "lohasExcluded",
      label: "🌱 로하스밀 빼기",
      on: room.lohasExcluded,
      patch: { lohasExcluded: !room.lohasExcluded },
    },
    {
      key: "mealCount",
      label: "🍱 2인분",
      on: getRoomMealCount(room) === 2,
      patch: { mealCount: getRoomMealCount(room) === 2 ? 1 : 2 },
    },
    {
      key: "paused",
      label: "⏸️ 일시 중지",
      on: room.paused,
      patch: room.paused
        ? { paused: false }
        : { paused: true, checked: false, issue: false },
    },
  ];

  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet a-editor" role="dialog" aria-modal="true">
        <div className="a-editor-head">
          <div>
            <div className="a-hint">{buildingLabel(buildingId)}</div>
            <h2>{room.room}</h2>
          </div>
          <button type="button" className="a-btn" onClick={onClose}>
            닫기 ✕
          </button>
        </div>

        <div className={`a-save-status ${status.startsWith("⚠") ? "error" : ""}`}>
          {status || "바꾸면 바로 저장됩니다"}
        </div>

        {/* 오늘 배달 상태 */}
        <div className="a-editor-section">
          <div className="a-label">오늘 배달 상태</div>
          {room.paused ? (
            <div className="a-muted">일시 중지 중인 집입니다.</div>
          ) : (
            <div className="a-status-row">
              <button
                type="button"
                className={`a-toggle ${room.checked ? "on green" : ""}`}
                onClick={() => save({ checked: !room.checked })}
              >
                {room.checked ? "✓ 배달 완료됨" : "배달 전"}
              </button>
              {room.issue ? (
                <button
                  type="button"
                  className="a-toggle on red"
                  onClick={() => save({ issue: false, issueReason: "", issueNote: "" })}
                >
                  🚨 문제 표시 지우기
                </button>
              ) : (
                <span className="a-muted">문제 없음</span>
              )}
            </div>
          )}
          {room.issue && (
            <div className="a-issue-detail">
              🚨 {room.issueReason || "문제 표시"}
              {room.issueNote ? ` - ${room.issueNote}` : ""}
            </div>
          )}
        </div>

        {/* 기본 설정 */}
        <div className="a-editor-section">
          <div className="a-label">배달 설정</div>
          <div className="a-toggle-grid">
            {toggles.map((t) => (
              <button
                key={t.key}
                type="button"
                className={`a-toggle ${t.on ? "on" : ""} ${t.key === "paused" ? "amber" : ""}`}
                aria-pressed={t.on}
                onClick={() => save(t.patch)}
              >
                <span className="box" aria-hidden="true">{t.on ? "✓" : ""}</span>
                {t.label}
              </button>
            ))}
          </div>
        </div>

        <div className="a-editor-section">
          <div className="a-label">특별 요청</div>
          <div className="a-choice">
            {["", ...SPECIAL_REQUESTS].map((value) => (
              <button
                key={value || "none"}
                type="button"
                aria-pressed={(room.specialRequest || "") === value}
                onClick={() => save({ specialRequest: value })}
              >
                {value || "없음"}
              </button>
            ))}
          </div>
        </div>

        <div className="a-editor-section">
          <label className="a-label" htmlFor="room-memo">
            메모 <span className="a-hint">봉사자에게 보입니다</span>
          </label>
          <textarea
            id="room-memo"
            className="a-textarea"
            value={memoValue}
            placeholder="예: 문 앞 의자 위에 두기"
            onChange={(e) => handleMemo(e.target.value)}
          />
        </div>

        <div className="a-editor-section">
          <label className="a-label" htmlFor="room-name">
            호수 이름 바꾸기
          </label>
          <div className="a-inline-form">
            <input
              id="room-name"
              type="text"
              className="a-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") e.currentTarget.blur();
              }}
              onBlur={handleRename}
            />
          </div>
        </div>

        <button type="button" className="a-btn danger wide" onClick={handleDelete} style={{ marginTop: 8 }}>
          🗑 이 호수 삭제
        </button>
      </div>
    </div>
  );
}
