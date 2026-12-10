import {
  doc,
  runTransaction,
  setDoc,
  arrayUnion,
  arrayRemove,
} from "firebase/firestore";
import { db } from "./firebase";

// 1~9동 외 따로 가져가는 집 / 다른 단지 등을 모아두는 특별 동
export const ETC_ID = "기타";

export const SPECIAL_REQUESTS = [
  "반찬만",
  "밥 많이",
  "밥 더 많이",
  "반찬 많이",
  "선물 배달",
];

export const ISSUE_REASONS = [
  "부재중",
  "수령 거부",
  "주소·호수 확인 필요",
  "기타 문제",
];

export const GUIDE_HEADINGS = ["기본 사용 방법", "버튼 안내"];

export const DEFAULT_VOLUNTEER_GUIDE = `기본 사용 방법
오늘 배달할 동을 눌러 주세요.
도시락 수량과 특이사항(국X, 2인분 등)을 확인한 뒤 배달해 주세요.
배달을 마치면 초록색 [배달 완료] 버튼을 눌러 주세요.
배달 중 문제가 있으면 [문제 있음] 버튼을 눌러 주세요.
잘못 눌렀으면 같은 버튼을 한 번 더 누르면 취소됩니다.

버튼 안내
✅ 배달 완료: 배달을 마친 집에서 눌러 주세요. 초록색으로 바뀝니다.
⚠️ 문제 있음: 부재중, 수령 거부 등 문제가 있을 때 눌러 주세요. 담당자가 바로 확인합니다.
📝 메모: 그 밖에 전할 내용은 화면 맨 아래 메모칸에 적어 주세요.
가 / 가+ / 가++: 화면 위 버튼으로 글자 크기를 바꿀 수 있습니다.`;

export const EMPTY_BUILDING = {
  lunch: 0,
  soup: 0,
  lohas: 0,
  rooms: [],
  notice: "",
  deliveryMemo: "",
};

export function buildingLabel(id) {
  return id === ETC_ID ? "기타동" : `${id}동`;
}

export function getRoomMealCount(room) {
  return Number(room?.mealCount) === 2 ? 2 : 1;
}

export function normalizeRoom(room) {
  return {
    checked: false,
    issue: false,
    ...room,
    mealCount: getRoomMealCount(room),
    paused: room.paused === true,
  };
}

export function sortRooms(rooms) {
  return [...rooms].sort((a, b) =>
    String(a.room).localeCompare(String(b.room), "ko", { numeric: true })
  );
}

export function getAllRooms(rooms) {
  return sortRooms((rooms || []).map(normalizeRoom));
}

export function getActiveRooms(rooms) {
  return getAllRooms(rooms).filter((room) => !room.paused);
}

export function getMealCounts(rooms) {
  return getActiveRooms(rooms).reduce(
    (counts, room) => {
      const meal = getRoomMealCount(room);
      return {
        lunch: counts.lunch + meal,
        soup: counts.soup + (room.soupExcluded ? 0 : meal),
        lohas: counts.lohas + (room.lohasExcluded ? 0 : meal),
      };
    },
    { lunch: 0, soup: 0, lohas: 0 }
  );
}

// 도시락 개수 기준 진행 현황
export function getProgress(rooms) {
  const active = getActiveRooms(rooms);
  const total = active.reduce((sum, r) => sum + getRoomMealCount(r), 0);
  const done = active.reduce(
    (sum, r) => (r.checked ? sum + getRoomMealCount(r) : sum),
    0
  );
  const issues = active.filter((r) => r.issue).length;
  return { done, total, issues, houses: active.length };
}

export function getBuildingState(progress) {
  if (progress.issues > 0) return "issue";
  if (progress.total > 0 && progress.done >= progress.total) return "done";
  if (progress.done > 0) return "progress";
  return "idle";
}

export const STATE_LABEL = {
  issue: "문제 있음",
  done: "완료",
  progress: "배달 중",
  idle: "시작 전",
};

export function hasRoomHighlight(room) {
  return Boolean(
    getRoomMealCount(room) > 1 ||
      room.soupExcluded ||
      room.lohasExcluded ||
      room.specialRequest ||
      room.memo
  );
}

/* ---------- Firestore 쓰기 (트랜잭션: 동시에 눌러도 서로 덮어쓰지 않음) ---------- */

export async function mutateRooms(buildingId, mutate) {
  const ref = doc(db, "buildings", buildingId);

  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const data = snap.exists() ? snap.data() : EMPTY_BUILDING;
    const rooms = mutate((data.rooms || []).map(normalizeRoom));

    if (snap.exists()) {
      tx.update(ref, { rooms, ...getMealCounts(rooms) });
    } else {
      tx.set(ref, { ...EMPTY_BUILDING, rooms, ...getMealCounts(rooms) });
    }
  });
}

export function updateRoom(buildingId, roomId, patch) {
  return mutateRooms(buildingId, (rooms) =>
    rooms.map((room) =>
      room.id === roomId ? { ...room, ...patch } : room
    )
  );
}

export function addRooms(buildingId, newRooms) {
  return mutateRooms(buildingId, (rooms) => [...rooms, ...newRooms]);
}

export function removeRoom(buildingId, roomId) {
  return mutateRooms(buildingId, (rooms) =>
    rooms.filter((room) => room.id !== roomId)
  );
}

export function resetBuildingStatus(buildingId) {
  return mutateRooms(buildingId, (rooms) =>
    rooms.map((room) => ({
      ...room,
      checked: false,
      issue: false,
      issueReason: "",
      issueNote: "",
    }))
  );
}

export function saveBuildingField(buildingId, fields) {
  return setDoc(doc(db, "buildings", buildingId), fields, { merge: true });
}

export function addToList(docId, field, value) {
  return setDoc(
    doc(db, "settings", docId),
    { [field]: arrayUnion(value) },
    { merge: true }
  );
}

export function removeFromList(docId, field, value) {
  return setDoc(
    doc(db, "settings", docId),
    { [field]: arrayRemove(value) },
    { merge: true }
  );
}

export function makeRoom(name, index = 0) {
  return {
    id: Date.now() + index,
    room: name,
    memo: "",
    mealCount: 1,
    soupExcluded: false,
    lohasExcluded: false,
    specialRequest: "",
    checked: false,
    issue: false,
    paused: false,
  };
}

// 입력창 내용을 호수 목록으로 바꿈
// 일반 동: "101 102, 1203호" → ["101호","102호","1203호"]
// 기타동: 한 줄에 하나씩 (띄어쓰기 허용)
export function parseRoomInput(text, isEtc) {
  const parts = isEtc
    ? text.split(/[\n,]/)
    : text.split(/[\s,]+/);

  return parts
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (!isEtc && /^\d+$/.test(p) ? `${p}호` : p));
}
