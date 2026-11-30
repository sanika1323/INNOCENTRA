import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AppShell } from '@/components/shell/AppShell';
import { CaseLayout } from '@/components/shell/CaseLayout';
import { Intro, shouldPlayIntro } from '@/features/intro/Intro';
import { SignIn } from '@/features/settings/SignIn';
import { useAuth } from '@/services/auth';

const Home = lazy(() => import('@/features/home/Home'));
const Story = lazy(() => import('@/features/story/Story'));
const EvidenceHub = lazy(() => import('@/features/evidence/EvidenceHub'));
const EvidenceNetwork = lazy(() => import('@/features/network/EvidenceNetwork'));
const FairnessReview = lazy(() => import('@/features/fairness/FairnessReview'));

function Loading() {
  return (
    <div className="grid h-full place-items-center">
      <span className="mono text-[12px] text-[var(--muted)]">loading…</span>
    </div>
  );
}

/** Old routes from the first version keep working. */
function Legacy({ to }: { to: string }) {
  const { caseId } = useParams();
  return <Navigate to={`/case/${caseId}${to ? `/${to}` : ''}`} replace />;
}

export function App() {
  const [intro, setIntro] = useState(shouldPlayIntro);
  const { reviewer, ready, init } = useAuth();
  useEffect(() => {
    init();
  }, [init]);
  return (
    <>
      {ready && !reviewer ? (
        <SignIn />
      ) : ready ? (
        <BrowserRouter>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route element={<AppShell />}>
                <Route path="/" element={<Home />} />
                <Route path="/cases" element={<Home scrollTo="all-cases" />} />
                <Route path="/explore" element={<Home scrollTo="rows" />} />
                <Route path="/case/:caseId" element={<CaseLayout />}>
                  <Route index element={<Story />} />
                  <Route path="evidence" element={<EvidenceHub />} />
                  <Route path="network" element={<EvidenceNetwork />} />
                  <Route path="fairness" element={<FairnessReview />} />
                  <Route path="report" element={<Legacy to="fairness?view=report" />} />
                  {/* earlier routes keep working */}
                  <Route path="timeline" element={<Legacy to="" />} />
                  <Route path="chronoline" element={<Legacy to="" />} />
                  <Route path="witnesses" element={<Legacy to="evidence?view=people" />} />
                  <Route path="desk" element={<Legacy to="evidence" />} />
                  <Route path="board" element={<Legacy to="network" />} />
                  <Route path="review" element={<Legacy to="fairness" />} />
                </Route>
                <Route path="*" element={<Home />} />
              </Route>
            </Routes>
          </Suspense>
        </BrowserRouter>
      ) : (
        <Loading />
      )}
      {intro && <Intro onFinish={() => setIntro(false)} />}
    </>
  );
}
