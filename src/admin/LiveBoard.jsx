import { useState } from "react";
import {
  ETC_ID,
  STATE_LABEL,
  buildingLabel,
  getAllRooms,
  getActiveRooms,
  getMealCounts,
  getProgress,
  getBuildingState,
  resetBuildingStatus,
  saveBuildingField,
} from "../shared";

function formatTime(date) {
  if (!date) return "-";
  return date.toLocaleTimeString("ko-KR", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
}

function percentOf(done, total) {
  return total ? Math.round((done / total) * 100) : 0;
}

export default function LiveBoard({
  ids,
  allIds,
  buildingDocs,
  lastUpdate,
  onOpenRoom,
  onOpenBuilding,
  showToast,
}) {
  const [mode, setMode] = useState("detail");
  const [isResetting, setIsResetting] = useState(false);

  const buildings = ids.map((id) => {
    const data = buildingDocs[id] || {};
    const progress = getProgress(data.rooms);
    return {
      id,
      data,
      progress,
      meals: getMealCounts(data.rooms),
      state: getBuildingState(progress),
      memo: (data.deliveryMemo || "").trim(),
    };
  });

  // 문제 있는 동을 맨 위로, 나머지는 동 번호 순서 유지
  const ordered = [
    ...buildings.filter((b) => b.state === "issue"),
    ...buildings.filter((b) => b.state !== "issue"),
  ];

  const totals = buildings.reduce(
    (acc, b) => ({
      done: acc.done + b.progress.done,
      total: acc.total + b.progress.total,
      issues: acc.issues + b.progress.issues,
      lunch: acc.lunch + b.meals.lunch,
      soup: acc.soup + b.meals.soup,
      lohas: acc.lohas + b.meals.lohas,
      doneBuildings: acc.doneBuildings + (b.state === "done" ? 1 : 0),
    }),
    { done: 0, total: 0, issues: 0, lunch: 0, soup: 0, lohas: 0, doneBuildings: 0 }
  );
  const totalPercent = percentOf(totals.done, totals.total);

  const issueList = buildings.flatMap((b) =>
    getActiveRooms(b.data.rooms)
      .filter((room) => room.issue)
      .map((room) => ({ buildingId: b.id, room }))
  );

  async function resetAll() {
    if (
      !window.confirm(
        "모든 동의 [배달 완료], [문제 표시], [배달 특이사항 메모]를 지울까요?\n(호수, 일시 중지, 메모 설정은 그대로 남습니다)"
      )
    ) {
      return;
    }

    setIsResetting(true);
    try {
      const targets = allIds.filter((id) => buildingDocs[id]);
      for (const id of targets) {
        await resetBuildingStatus(id);
        await saveBuildingField(id, { deliveryMemo: "" });
      }
      showToast("전체 배달 현황을 초기화했습니다.");
    } catch (error) {
      console.error(error);
      showToast("초기화 중 오류가 났습니다. 다시 시도해 주세요.", {
        type: "error",
      });
    } finally {
      setIsResetting(false);
    }
  }

  return (
    <div>
      {/* 전체 진행 */}
      <section className="a-card a-overall">
        <div className="a-overall-top">
          <div>
            <div className="a-overall-label">전체 배달 진행</div>
            <div className="a-overall-num">
              <strong>{totals.done}</strong> / {totals.total}개
              <span className="pct">{totalPercent}%</span>
            </div>
          </div>
          <div className="a-overall-chips">
            <span className="a-chip">
              남음 <b>{Math.max(totals.total - totals.done, 0)}</b>
            </span>
            <span className="a-chip green">
              완료 동 <b>{totals.doneBuildings}</b>/{buildings.length}
            </span>
            <span className={`a-chip ${totals.issues ? "red" : ""}`}>
              문제 <b>{totals.issues}</b>
            </span>
          </div>
        </div>
        <div className={`bar big ${totals.issues ? "" : totalPercent === 100 ? "done" : ""}`}>
          <span style={{ width: `${totalPercent}%` }} />
        </div>
        <div className="a-overall-meals">
          <span>🍱 도시락 {totals.lunch}</span>
          <span>🥣 국 {totals.soup}</span>
          <span>🌱 로하스밀 {totals.lohas}</span>
          <span className="a-updated">마지막 업데이트 {formatTime(lastUpdate)}</span>
        </div>
      </section>

      {/* 문제 목록 */}
      {issueList.length > 0 && (
        <section className="a-card a-issues">
          <h2>🚨 확인이 필요한 집 ({issueList.length})</h2>
          <div className="a-issue-list">
            {issueList.map(({ buildingId, room }) => (
              <button
                key={`${buildingId}-${room.id}`}
                type="button"
                onClick={() => onOpenRoom(buildingId, room.id)}
              >
                <b>
                  {buildingLabel(buildingId)} {room.room}
                </b>
                <span>
                  {room.issueReason || "문제 표시"}
                  {room.issueNote ? ` · ${room.issueNote}` : ""}
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* 보기 방식 + 범례 */}
      <div className="a-board-tools">
        <div className="a-seg">
          {[
            ["detail", "호수까지 보기"],
            ["simple", "동만 보기"],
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
        <div className="a-legend">
          <span><i className="lg idle" />대기</span>
          <span><i className="lg done" />완료</span>
          <span><i className="lg issue" />문제</span>
          <span><i className="lg paused" />일시중지</span>
        </div>
      </div>

      {/* 동별 카드 */}
      <div className={`a-board ${mode}`}>
        {ordered.map((b) => {
          const pct = percentOf(b.progress.done, b.progress.total);
          return (
            <section key={b.id} className={`a-bcard ${b.state}`}>
              <div className="a-bcard-head">
                <button
                  type="button"
                  className="a-bcard-name"
                  title="이 동 관리로 이동"
                  onClick={() => onOpenBuilding(b.id)}
                >
                  {buildingLabel(b.id)}
                </button>
                <span className={`a-pill ${b.state}`}>
                  {b.state === "issue"
                    ? `🚨 문제 ${b.progress.issues}`
                    : STATE_LABEL[b.state]}
                </span>
                <span className="a-bcard-count">
                  {b.progress.done}/{b.progress.total}
                </span>
              </div>
              <div className={`bar ${b.state === "done" ? "done" : b.state === "issue" ? "issue" : ""}`}>
                <span style={{ width: `${pct}%` }} />
              </div>

              {b.memo && (
                <div className="a-bcard-memo" title={b.memo}>
                  📝 {b.memo}
                </div>
              )}

              {mode === "detail" && (
                <div className="a-room-grid">
                  {getAllRooms(b.data.rooms).map((room) => {
                    const cls = room.paused
                      ? "paused"
                      : room.issue
                        ? "issue"
                        : room.checked
                          ? "done"
                          : "idle";
                    return (
                      <button
                        key={room.id}
                        type="button"
                        className={`a-room-chip ${cls}`}
                        title={`${buildingLabel(b.id)} ${room.room}${
                          room.issueReason ? ` - ${room.issueReason}` : ""
                        }`}
                        onClick={() => onOpenRoom(b.id, room.id)}
                      >
                        <span className="nm">
                          {b.id === ETC_ID ? room.room : String(room.room).replace(/호$/, "")}
                        </span>
                        <span className="ic" aria-hidden="true">
                          {cls === "issue"
                            ? "!"
                            : cls === "done"
                              ? "✓"
                              : cls === "paused"
                                ? "⏸️"
                                : ""}
                        </span>
                      </button>
                    );
                  })}
                  {(b.data.rooms || []).length === 0 && (
                    <span className="a-muted">호수 없음</span>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      <button
        type="button"
        className="a-btn danger wide"
        onClick={resetAll}
        disabled={isResetting}
        style={{ marginTop: 24 }}
      >
        {isResetting ? "초기화 중..." : "🔄 전체 배달 현황 초기화 (다음 배달 준비)"}
      </button>
    </div>
  );
}
