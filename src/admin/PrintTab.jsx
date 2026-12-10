import { useState } from "react";
import {
  SPECIAL_REQUESTS,
  buildingLabel,
  getAllRooms,
  getActiveRooms,
  getMealCounts,
  getRoomMealCount,
} from "../shared";

function todayText() {
  return new Date().toLocaleDateString("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
  });
}

function summarize(data) {
  const active = getActiveRooms(data?.rooms);
  const meals = getMealCounts(active);
  const requests = {};
  active.forEach((room) => {
    if (room.specialRequest) {
      requests[room.specialRequest] = (requests[room.specialRequest] || 0) + 1;
    }
  });
  return {
    houses: active.length,
    twoServings: active.filter((r) => getRoomMealCount(r) > 1).length,
    requests,
    ...meals,
  };
}

function requestText(requests) {
  const keys = [
    ...SPECIAL_REQUESTS.filter((k) => requests[k]),
    ...Object.keys(requests).filter((k) => !SPECIAL_REQUESTS.includes(k)),
  ];
  return keys.map((k) => `${k} ${requests[k]}`).join(", ") || "-";
}

export default function PrintTab({ ids, buildingDocs }) {
  const [mode, setMode] = useState("sheet");
  const [excluded, setExcluded] = useState([]);
  const [pageBreak, setPageBreak] = useState(true);

  const selected = ids.filter((id) => !excluded.includes(id));
  const rows = selected.map((id) => ({ id, ...summarize(buildingDocs[id]) }));
  const total = rows.reduce(
    (acc, r) => {
      const requests = { ...acc.requests };
      Object.entries(r.requests).forEach(([k, v]) => {
        requests[k] = (requests[k] || 0) + v;
      });
      return {
        houses: acc.houses + r.houses,
        lunch: acc.lunch + r.lunch,
        soup: acc.soup + r.soup,
        lohas: acc.lohas + r.lohas,
        twoServings: acc.twoServings + r.twoServings,
        requests,
      };
    },
    { houses: 0, lunch: 0, soup: 0, lohas: 0, twoServings: 0, requests: {} }
  );

  function toggle(id) {
    setExcluded((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <div>
      <section className="a-card no-print">
        <div className="a-card-title">🖨 인쇄</div>
        <div className="a-seg" style={{ marginBottom: 12 }}>
          {[
            ["sheet", "준비 수량표"],
            ["list", "배달 명단"],
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={mode === key}
              onClick={() => setMode(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="a-label" style={{ marginTop: 0 }}>
          인쇄할 동 <span className="a-hint">눌러서 빼기/넣기</span>
        </div>
        <div className="a-bchips">
          {ids.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={!excluded.includes(id)}
              onClick={() => toggle(id)}
            >
              {buildingLabel(id)}
            </button>
          ))}
        </div>

        {mode === "list" && (
          <label className="a-check">
            <input
              type="checkbox"
              checked={pageBreak}
              onChange={(e) => setPageBreak(e.target.checked)}
            />
            동마다 새 종이에 인쇄 (봉사자에게 한 장씩 나눠줄 때)
          </label>
        )}

        <div className="a-row-end">
          <span className="a-hint">
            아래 미리보기 그대로 인쇄됩니다. 인쇄 창에서 'PDF로 저장'도 할 수 있어요.
          </span>
          <button
            type="button"
            className="a-btn primary"
            disabled={selected.length === 0}
            onClick={() => window.print()}
          >
            🖨 인쇄하기
          </button>
        </div>
      </section>

      <div className="print-area">
        {mode === "sheet" ? (
          <div className="p-sheet">
            <h1>🍱 도시락 준비 수량표</h1>
            <div className="p-date">{todayText()} · 일시 중지 집 제외</div>
            <table className="p-table">
              <thead>
                <tr>
                  <th>동</th>
                  <th>집</th>
                  <th>🍱 도시락</th>
                  <th>🥣 국</th>
                  <th>🌱 로하스밀</th>
                  <th>2인분 집</th>
                  <th className="left">특별 요청</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="b">{buildingLabel(r.id)}</td>
                    <td>{r.houses}</td>
                    <td className="b">{r.lunch}</td>
                    <td>{r.soup}</td>
                    <td>{r.lohas}</td>
                    <td>{r.twoServings || "-"}</td>
                    <td className="left">{requestText(r.requests)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td className="b">합계</td>
                  <td>{total.houses}</td>
                  <td className="b">{total.lunch}</td>
                  <td className="b">{total.soup}</td>
                  <td className="b">{total.lohas}</td>
                  <td>{total.twoServings || "-"}</td>
                  <td className="left">{requestText(total.requests)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : (
          <div className="p-list">
            {selected.map((id) => {
              const all = getAllRooms(buildingDocs[id]?.rooms);
              const active = all.filter((r) => !r.paused);
              const paused = all.filter((r) => r.paused);
              const meals = getMealCounts(active);
              const notice = (buildingDocs[id]?.notice || "").trim();

              return (
                <section key={id} className={`p-building ${pageBreak ? "break" : ""}`}>
                  <div className="p-bhead">
                    <h2>{buildingLabel(id)} 배달 명단</h2>
                    <span>
                      {todayText()} · 🍱 {meals.lunch} · 🥣 {meals.soup} · 🌱 {meals.lohas} ·{" "}
                      {active.length}집
                    </span>
                  </div>
                  {notice && <div className="p-notice">📢 {notice}</div>}
                  <table className="p-table">
                    <thead>
                      <tr>
                        <th style={{ width: "2.2em" }}>완료</th>
                        <th>호수</th>
                        <th>수량</th>
                        <th>빼기</th>
                        <th>특별 요청</th>
                        <th className="left">메모</th>
                      </tr>
                    </thead>
                    <tbody>
                      {active.map((room) => (
                        <tr key={room.id}>
                          <td><span className="p-box" /></td>
                          <td className="b nowrap">{room.room}</td>
                          <td className={getRoomMealCount(room) > 1 ? "b" : ""}>
                            {getRoomMealCount(room)}
                          </td>
                          <td className="nowrap">
                            {[room.soupExcluded && "국X", room.lohasExcluded && "로하스X"]
                              .filter(Boolean)
                              .join(" ") || ""}
                          </td>
                          <td className="nowrap">{room.specialRequest || ""}</td>
                          <td className="left">{room.memo || ""}</td>
                        </tr>
                      ))}
                      {active.length === 0 && (
                        <tr>
                          <td colSpan={6}>배달할 집이 없습니다.</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                  {paused.length > 0 && (
                    <div className="p-paused">
                      ⏸️ 일시 중지 (배달 안 함): {paused.map((r) => r.room).join(", ")}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
