import {
  createRouter,
  createRootRoute,
  createRoute,
  createHashHistory,
} from "@tanstack/react-router";
import RootLayout from "./RootLayout";
import WelcomePage from "./WelcomePage";
import FromThemeProvider from "./FromThemeContext";
import SentenceListPage from "./SentenceListPage";
import SentencePage from "./SentencePage";
import GenerationPage from "./GenerationPage";
import VideoMode from "./VideoMode";
import IngestMode from "./IngestMode";
import VocabExtractPage from "./VocabExtractPage";
import BaserowVocabPage from "./BaserowVocabPage";
import AliasProvider from "./AliasContext";
import AliasListPage from "./AliasListPage";
import AliasGamePage from "./AliasGamePage";
import StoriesPage from "./StoriesPage";
import VocabTextsPage from "./VocabTextsPage";
import { countPageview } from "./goatcounter";

const rootRoute = createRootRoute({ component: RootLayout });

const welcomeRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
  component: WelcomePage,
});

const fromThemeLayoutRoute = createRoute({
  id: "fromThemeLayout",
  getParentRoute: () => rootRoute,
  component: FromThemeProvider,
});

const sentenceListRoute = createRoute({
  getParentRoute: () => fromThemeLayoutRoute,
  path: "/translation-exercise",
  component: SentenceListPage,
});

const sentenceRoute = createRoute({
  getParentRoute: () => fromThemeLayoutRoute,
  path: "/sentence/$id",
  component: SentencePage,
});

const generateRoute = createRoute({
  getParentRoute: () => fromThemeLayoutRoute,
  path: "/generate",
  component: GenerationPage,
});

const videoRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/video",
  component: VideoMode,
});

const ingestRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vocab-practice",
  component: IngestMode,
});

const vocabExtractRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vocab-extract",
  component: VocabExtractPage,
});

const baserowVocabRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/baserow-vocab",
  component: BaserowVocabPage,
});

const storiesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/stories",
  component: StoriesPage,
});

const vocabTextsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/vocab-texts",
  component: VocabTextsPage,
});

const aliasLayoutRoute = createRoute({
  id: "aliasLayout",
  getParentRoute: () => rootRoute,
  component: AliasProvider,
});

const aliasListRoute = createRoute({
  getParentRoute: () => aliasLayoutRoute,
  path: "/alias",
  component: AliasListPage,
});

const aliasGameRoute = createRoute({
  getParentRoute: () => aliasLayoutRoute,
  path: "/alias/$id",
  component: AliasGamePage,
});

const routeTree = rootRoute.addChildren([
  welcomeRoute,
  fromThemeLayoutRoute.addChildren([
    sentenceListRoute,
    sentenceRoute,
    generateRoute,
  ]),
  videoRoute,
  ingestRoute,
  vocabExtractRoute,
  baserowVocabRoute,
  aliasLayoutRoute.addChildren([aliasListRoute, aliasGameRoute]),
  storiesRoute,
  vocabTextsRoute,
]);

export const router = createRouter({
  routeTree,
  history: createHashHistory(),
});

// One page view per route change, grouped by route pattern (e.g.
// "/sentence/$id") rather than by concrete URL. Search-param-only changes
// are not counted.
router.subscribe("onResolved", ({ pathChanged }) => {
  if (!pathChanged) return;
  const matches = router.state.matches;
  const leaf = matches[matches.length - 1];
  countPageview("/opimasin/#" + (leaf?.fullPath ?? "/"));
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}
