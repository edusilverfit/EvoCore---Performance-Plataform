export const workoutCategories = [
  { value: "STRENGTH", label: "Musculação" },
  { value: "RUNNING", label: "Corrida" },
  { value: "CROSSFIT", label: "CrossFit" },
  { value: "FUNCTIONAL", label: "Funcional" },
  { value: "HYROX", label: "Hyrox" },
] as const;

export type WorkoutCategory = (typeof workoutCategories)[number]["value"];

export function isWorkoutCategory(value: string): value is WorkoutCategory {
  return workoutCategories.some((category) => category.value === value);
}

export const workoutCategoryLabels: Record<WorkoutCategory, string> = {
  STRENGTH: "Musculação",
  RUNNING: "Corrida",
  CROSSFIT: "CrossFit",
  FUNCTIONAL: "Funcional",
  HYROX: "Hyrox",
};
