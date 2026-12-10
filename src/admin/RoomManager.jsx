import { useState } from "react";
import { db } from "../firebase";
import { doc, setDoc, getDoc } from "firebase/firestore";
import {
  ETC_ID,
  EMPTY_BUILDING,
  buildingLabel,
  getAllRooms,
  getActiveRooms,
  getMealCounts,
  getRoomMealCount,
  hasRoomHighlight,
  addRooms,
  makeRoom,
  parseRoomInput,
  resetBuildingStatus,
  saveBuildingField,
  addToList,
} from "../shared";

const FILTERS = [
  ["all", "전체"],
  ["special", "특이사항 있음"],
  ["paused", "일시 중지"],
];

export default function RoomManager({
  buildingId,
  data,
  isEtc = false,
  buildingIds = [],
  allIds = [],
  onSelectBuilding,
  onOpenRoom,
  showToast,
}) {
  const [newBuilding, setNewBuilding] = useState("");
  const [showAddBuilding, setShowAddBuilding] = useState(false);
  const [roomInput, setRoomInput] = useState("");
  const [addMessage, setAddMessage] = useState("");
  const [filter, setFilter] = useState("all");
  const [noticeDraft, setNoticeDraft] = useState(null);
  const [noticeStatus, setNoticeStatus] = useState("");

  const rooms = getAllRooms(data?.rooms);
  const meals = getMealCounts(rooms);
  const activeCount = getActiveRooms(rooms).length;
  const pausedCount = rooms.length - activeCount;
  const specialCount = rooms.filter(hasRoomHighlight).length;
  const serverNotice = data?.notice || "";
  const noticeValue = noticeDraft ?? serverNotice;
  const noticeDirty = noticeDraft !== null && noticeDraft !== serverNotice;
  const memo = (data?.deliveryMemo || "").trim();

  const filtered = rooms.filter((room) =>
    filter === "special"
      ? hasRoomHighlight(room)
      : filter === "paused"
        ? room.paused
        : true
  );

  async function handleAddBuilding() {
    const id = newBuilding.trim().replace(/동$/, "");
    if (!id) return;
    if (id === ETC_ID) {
      alert("'기타'는 기타동 탭에서 관리합니다.");
      return;
    }
    if (allIds.includes(id)) {
      alert(`${id}동은 이미 있습니다. (숨긴 동이라면 설정 탭에서 복구할 수 있어요)`);
      return;
    }

    try {
      const ref = doc(db, "buildings", id);
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, EMPTY_BUILDING);
      }
      await addToList("buildings", "list", id);
      setNewBuilding("");
      setShowAddBuilding(false);
      onSelectBuilding?.(id);
      showToast(`${id}동을 추가했습니다.`);
    } catch (error) {
      console.error(error);
      showToast("동 추가에 실패했습니다.", { type: "error" });
    }
  }

  async function handleAddRooms() {
    const names = parseRoomInput(roomInput, isEtc);
    if (!names.length) return;

    const existing = new Set(rooms.map((r) => String(r.room).trim()));
    const seen = new Set();
    const toAdd = [];
    const skipped = [];

    names.forEach((name) => {
      if (existing.has(name) || seen.has(name)) {
        skipped.push(name);
      } else {
        seen.add(name);
        toAdd.push(name);
      }
    });

    if (toAdd.length) {
      try {
        await addRooms(
          buildingId,
          toAdd.map((name, i) => makeRoom(name, i))
        );
      } catch (error) {
        console.error(error);
        showToast("호수 추가에 실패했습니다.", { type: "error" });
        return;
      }
    }

    setRoomInput("");
    setAddMessage(
      [
        toAdd.length ? `✓ ${toAdd.join(", ")} 추가됨` : "",
        skipped.length ? `이미 있어서 건너뜀: ${skipped.join(", ")}` : "",
      ]
        .filter(Boolean)
        .join(" / ")
    );
  }

  async function saveNotice() {
    if (!noticeDirty) return;
    const value = noticeDraft;
    setNoticeStatus("저장 중...");
    try {
      await saveBuildingField(buildingId, { notice: value });
      setNoticeDraft(null);
      setNoticeStatus("✓ 저장됨");
    } catch (error) {
      console.error(error);
      setNoticeStatus("저장 실패");
    }
  }

  async function handleResetChecks() {
    if (!window.confirm(`${buildingLabel(buildingId)}의 배달 완료·문제 표시를 모두 지울까요?`)) {
      return;
    }
    try {
      await resetBuildingStatus(buildingId);
      showToast(`${buildingLabel(buildingId)} 체크를 초기화했습니다.`);
    } catch (error) {
      console.error(error);
      showToast("초기화에 실패했습니다.", { type: "error" });
    }
  }

  async function handleHide() {
    if (
      !window.confirm(
        `${buildingLabel(buildingId)}을(를) 숨길까요?\n봉사자 화면과 현황판에서 안 보이게 됩니다. (설정 탭에서 복구 가능)`
      )
    ) {
      return;
    }
    await addToList("buildingHidden", "hidden", buildingId);
    showToast(`${buildingLabel(buildingId)}을(를) 숨겼습니다.`);
  }

  async function handleClearMemo() {
    if (!window.confirm("봉사자가 남긴 배달 특이사항 메모를 지울까요?")) return;
    await saveBuildingField(buildingId, { deliveryMemo: "" });
  }

  return (
    <div>
      {!isEtc && (
        <section className="a-card">
          <div className="a-card-title">동 선택</div>
          <div className="a-bchips">
            {buildingIds.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={id === buildingId}
                onClick={() => {
                  if (
                    noticeDirty &&
                    !window.confirm("저장하지 않은 동 공지가 있습니다. 이동할까요?")
                  ) {
                    return;
                  }
                  onSelectBuilding(id);
                }}
              >
                {id}동
              </button>
            ))}
            <button
              type="button"
              className="add"
              onClick={() => setShowAddBuilding((v) => !v)}
            >
              ＋ 동 추가
            </button>
          </div>

          {showAddBuilding && (
            <div className="a-inline-form">
              <input
                type="text"
                value={newBuilding}
                placeholder="예: 410 또는 404-1"
                onChange={(e) => setNewBuilding(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddBuilding();
                }}
              />
              <button type="button" className="a-btn primary" onClick={handleAddBuilding}>
                추가
              </button>
            </div>
          )}
        </section>
      )}

      {isEtc && (
        <section className="a-card a-etc-intro">
          <div className="a-card-title">📦 기타동</div>
          <p>
            40n동에 속하지만 따로 가져가는 집, 다른 단지 등 동·호수 형식에
            맞지 않는 배달을 모아 관리합니다. <b>봉사자 화면에는 보이지 않고</b>,
            관리자 현황판과 전체 개수에만 포함됩니다. 배달 완료 표시는 현황판에서
            호수를 눌러 할 수 있습니다.
          </p>
        </section>
      )}

      {!buildingId && (
        <div className="a-card a-muted">표시할 동이 없습니다. 동을 추가해 주세요.</div>
      )}

      {buildingId && (
        <>
          <section className="a-card">
            <div className="a-bhead">
              <h2>{buildingLabel(buildingId)}</h2>
              <div className="a-bhead-actions">
                <button type="button" className="a-btn small" onClick={handleResetChecks}>
                  체크 초기화
                </button>
                {!isEtc && (
                  <button type="button" className="a-btn small danger-outline" onClick={handleHide}>
                    이 동 숨기기
                  </button>
                )}
              </div>
            </div>
            <div className="a-summary">
              <span>🍱 도시락 <b>{meals.lunch}</b></span>
              <span>🥣 국 <b>{meals.soup}</b></span>
              <span>🌱 로하스밀 <b>{meals.lohas}</b></span>
              <span>🏠 <b>{activeCount}</b>집{pausedCount > 0 && ` (일시 중지 ${pausedCount})`}</span>
            </div>

            <label className="a-label" htmlFor="b-notice">
              📢 {buildingLabel(buildingId)} 공지 <span className="a-hint">봉사자 화면 위쪽에 보입니다</span>
            </label>
            <textarea
              id="b-notice"
              className="a-textarea"
              value={noticeValue}
              placeholder="이 동 봉사자에게 전할 공지"
              onChange={(e) => {
                setNoticeDraft(e.target.value);
                setNoticeStatus("");
              }}
              onBlur={saveNotice}
            />
            <div className="a-row-end">
              <span className="a-hint">{noticeDirty ? "저장 안 됨" : noticeStatus}</span>
              <button
                type="button"
                className="a-btn primary small"
                disabled={!noticeDirty}
                onClick={saveNotice}
              >
                공지 저장
              </button>
            </div>

            <div className="a-memo-box">
              <div className="a-memo-head">
                <b>📝 배달 특이사항 메모 (봉사자 작성)</b>
                {memo && (
                  <button type="button" className="a-btn small" onClick={handleClearMemo}>
                    지우기
                  </button>
                )}
              </div>
              <div className={memo ? "" : "a-muted"}>
                {memo || "아직 입력된 메모가 없습니다."}
              </div>
            </div>
          </section>

          <section className="a-card">
            <div className="a-card-title">＋ 호수 추가</div>
            {isEtc ? (
              <textarea
                className="a-textarea"
                value={roomInput}
                placeholder={"한 줄에 하나씩 입력\n예: 405동 1203호 (따로 가져감)\n예: ○○아파트 101동 502호"}
                onChange={(e) => setRoomInput(e.target.value)}
                style={{ minHeight: 90 }}
              />
            ) : (
              <input
                type="text"
                className="a-input"
                value={roomInput}
                placeholder="여러 개는 띄어쓰기로: 101 305 1203"
                onChange={(e) => setRoomInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleAddRooms();
                }}
              />
            )}
            <div className="a-row-end">
              <span className="a-hint">{addMessage}</span>
              <button
                type="button"
                className="a-btn primary"
                onClick={handleAddRooms}
                disabled={!roomInput.trim()}
              >
                추가
              </button>
            </div>
          </section>

          <section className="a-card">
            <div className="a-list-head">
              <div className="a-card-title" style={{ margin: 0 }}>
                호수 목록 <span className="a-hint">눌러서 수정</span>
              </div>
              <div className="a-seg small">
                {FILTERS.map(([key, label]) => {
                  const count =
                    key === "all" ? rooms.length : key === "special" ? specialCount : pausedCount;
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={filter === key}
                      onClick={() => setFilter(key)}
                    >
                      {label} {count}
                    </button>
                  );
                })}
              </div>
            </div>

            {filtered.length === 0 && (
              <div className="a-muted" style={{ padding: "16px 0" }}>
                {rooms.length === 0 ? "아직 호수가 없습니다. 위에서 추가해 주세요." : "해당하는 호수가 없습니다."}
              </div>
            )}

            <ul className="a-room-list">
              {filtered.map((room) => (
                <li key={room.id}>
                  <button
                    type="button"
                    className={room.paused ? "paused" : ""}
                    onClick={() => onOpenRoom(room.id)}
                  >
                    <span className="nm">{room.room}</span>
                    <span className="tags">
                      {room.paused && <span className="badge gray">⏸️ 일시 중지</span>}
                      {getRoomMealCount(room) > 1 && <span className="badge blue">2인분</span>}
                      {room.soupExcluded && <span className="badge">국X</span>}
                      {room.lohasExcluded && <span className="badge">로하스X</span>}
                      {room.specialRequest && (
                        <span className="badge purple">{room.specialRequest}</span>
                      )}
                      {room.memo && (
                        <span className="badge gray memo" title={room.memo}>
                          📝 {room.memo}
                        </span>
                      )}
                    </span>
                    <span className="chev" aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
