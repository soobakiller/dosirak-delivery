import {
  buildingLabel,
  getAllRooms,
  getRoomMealCount,
} from "../shared";

function escapeRegExp(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// "102" → 102호와 정확히 같은 호수 / 1102호처럼 숫자가 들어간 호수 구분
function searchRooms(query, buildingDocs, hiddenIds) {
  const q = query.trim().replace(/\s+/g, "").replace(/호$/, "");
  if (!q) return { exact: [], partial: [] };

  const exactRe = new RegExp(`(^|[^0-9])${escapeRegExp(q)}(호|$)`);
  const exact = [];
  const partial = [];

  Object.keys(buildingDocs)
    .sort((a, b) => a.localeCompare(b, "ko", { numeric: true }))
    .forEach((buildingId) => {
      getAllRooms(buildingDocs[buildingId]?.rooms).forEach((room) => {
        const name = String(room.room).replace(/\s+/g, "");
        const item = {
          buildingId,
          room,
          hidden: hiddenIds.includes(buildingId),
        };
        if (exactRe.test(name)) exact.push(item);
        else if (name.includes(q)) partial.push(item);
      });
    });

  return { exact, partial };
}

function ResultRow({ item, onOpen }) {
  const { buildingId, room, hidden } = item;
  const state = room.paused
    ? ["gray", "⏸️ 일시 중지"]
    : room.issue
      ? ["red", `🚨 ${room.issueReason || "문제"}`]
      : room.checked
        ? ["green", "✓ 배달 완료"]
        : null;

  return (
    <li>
      <button type="button" onClick={() => onOpen(buildingId, room.id)}>
        <span className="where">
          <b>{buildingLabel(buildingId)}</b>
          {hidden && <span className="a-hint"> (숨김)</span>}
        </span>
        <span className="nm">{room.room}</span>
        <span className="tags">
          {state && <span className={`badge ${state[0]}`}>{state[1]}</span>}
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
  );
}

export default function RoomSearch({ query, buildingDocs, hiddenIds, onOpen }) {
  const { exact, partial } = searchRooms(query, buildingDocs, hiddenIds);
  const shown = query.trim().replace(/호$/, "");

  return (
    <section className="a-card a-search-results">
      <div className="a-card-title">
        🔍 “{shown}” 검색 결과{" "}
        <span className="a-hint">눌러서 수정</span>
      </div>

      {exact.length === 0 && partial.length === 0 && (
        <p className="a-muted">찾는 호수가 없습니다.</p>
      )}

      {exact.length > 0 && (
        <>
          <div className="a-search-group">
            {shown}호 — {exact.length}곳
          </div>
          <ul className="a-room-list">
            {exact.map((item) => (
              <ResultRow key={`${item.buildingId}-${item.room.id}`} item={item} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}

      {partial.length > 0 && (
        <>
          <div className="a-search-group muted">
            “{shown}”이(가) 들어간 다른 호수 — {partial.length}곳
          </div>
          <ul className="a-room-list">
            {partial.map((item) => (
              <ResultRow key={`${item.buildingId}-${item.room.id}`} item={item} onOpen={onOpen} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
