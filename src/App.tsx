import { useEffect } from "react";
import { useStore } from "./store/useStore";
import { AppHeader } from "./components/AppHeader";
import { GanttPage } from "./components/GanttPage";

export default function App() {
  const init = useStore((s) => s.init);
  useEffect(() => {
    void init();
  }, [init]);
  return (
    <div className="app-root">
      <AppHeader />
      <GanttPage />
    </div>
  );
}
