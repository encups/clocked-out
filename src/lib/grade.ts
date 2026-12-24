export const grade = (score: number) =>
  score >= 90 ? { label: "Exceeds expectations", tone: "text-green-deep", line: "This will not be reflected in your salary." }
  : score >= 70 ? { label: "Meets expectations", tone: "text-blue", line: "Adequate. The highest honor we offer." }
  : score >= 45 ? { label: "Needs improvement", tone: "text-red-deep", line: "Your performance has been documented." }
  : { label: "See HR", tone: "text-red-deep", line: "HR will be in touch." };
