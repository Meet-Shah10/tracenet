import { WorkbenchProvider, useWorkbench } from './context/WorkbenchContext';
import { TopBar } from './components/navigation/TopBar';
import { PipelineSpine } from './components/navigation/PipelineSpine';
import { CommandPalette } from './components/navigation/CommandPalette';
import { GuidedTourCard } from './components/navigation/GuidedTourCard';

function WorkbenchShell() {
  const { activeStage } = useWorkbench();
  const ActiveStageComponent = activeStage.component;

  return (
    <div className="min-h-screen flex flex-col pb-24">
      <TopBar />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 flex flex-col gap-5">
        <ActiveStageComponent />
      </main>

      <GuidedTourCard />
      <PipelineSpine />
      <CommandPalette />
    </div>
  );
}

export default function App() {
  return (
    <WorkbenchProvider defaultStage="overview">
      <WorkbenchShell />
    </WorkbenchProvider>
  );
}
