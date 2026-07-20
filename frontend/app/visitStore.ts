import AsyncStorage from "@react-native-async-storage/async-storage";

export type VisitTask = {
  visit_id: number | string;
  title: string;
  date: string;
  visit_time?: string;
  status: string;
  assigned_to?: string;
  assigned_to_name?: string;
  assigned_to_nik?: string;
  assigned_to_role?: string;
  leader_name?: string;
  location: {
    name: string;
    address: string;
    latitude: number;
    longitude: number;
  };
  checkin?: any;
  report?: any;
  checkout?: any;
};

const TASK_KEY = "localVisitTasks";

export async function getCurrentUser() {
  const raw = await AsyncStorage.getItem("user");
  return raw ? JSON.parse(raw) : null;
}

export async function getLocalTasks(): Promise<VisitTask[]> {
  const raw = await AsyncStorage.getItem(TASK_KEY);
  return raw ? JSON.parse(raw) : [];
}

export async function saveLocalTasks(tasks: VisitTask[]) {
  await AsyncStorage.setItem(TASK_KEY, JSON.stringify(tasks));
}

export async function addLocalTask(task: VisitTask) {
  const tasks = await getLocalTasks();
  const next = [task, ...tasks];
  await saveLocalTasks(next);
  return next;
}

export async function findLocalTask(visitId: string | number) {
  const tasks = await getLocalTasks();
  return tasks.find((item) => String(item.visit_id) === String(visitId)) || null;
}

export async function updateLocalTask(
  visitId: string | number,
  patch: Partial<VisitTask>,
) {
  const tasks = await getLocalTasks();

  const next = tasks.map((item) =>
    String(item.visit_id) === String(visitId)
      ? { ...item, ...patch, location: patch.location || item.location }
      : item,
  );

  await saveLocalTasks(next);
}