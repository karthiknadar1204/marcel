import {
  IconBrandGithub,
  IconCheck,
  IconCircleCheck,
  IconGitBranch,
  IconGitCommit,
  IconTerminal2,
  IconWorld,
} from "@tabler/icons-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const stages = [
  { value: "source", label: "Source", icon: IconGitBranch },
  { value: "build", label: "Build", icon: IconTerminal2 },
  { value: "publish", label: "Publish", icon: IconWorld },
];

export function DeploymentExample() {
  return (
    <Tabs defaultValue="source" className="example">
      <div className="example-bar">
        <span>Example deployment</span>
        <span className="example-project">atlas / site</span>
      </div>
      <TabsList className="stage-list" aria-label="Deployment stages" activateOnFocus>
        {stages.map(({ value, label, icon: Icon }) => (
          <TabsTrigger key={value} value={value} className="stage-trigger">
            <Icon aria-hidden="true" /> {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="source" className="stage-panel">
        <div className="panel-heading">
          <IconBrandGithub aria-hidden="true" />
          <h3>Source repository</h3>
        </div>
        <div className="repo-line">
          <span>atlas <span className="slash">/</span> site</span>
          <code className="branch-tag"><IconGitBranch aria-hidden="true" /> main</code>
        </div>
        <p className="commit-line"><IconGitCommit aria-hidden="true" /><code>7f3c2a1</code><span>Update homepage</span></p>
      </TabsContent>
      <TabsContent value="build" className="stage-panel">
        <div className="panel-heading">
          <IconTerminal2 aria-hidden="true" />
          <h3>Build output</h3>
        </div>
        <div className="terminal-lines">
          <code><span>$</span> bun run build</code>
          <code>Compiling site…</code>
          <code><IconCheck aria-hidden="true" /> Static files ready</code>
        </div>
      </TabsContent>
      <TabsContent value="publish" className="stage-panel">
        <div className="panel-heading">
          <IconWorld aria-hidden="true" />
          <h3>Production deployment</h3>
        </div>
        <div className="release-url"><span>https://</span>atlas.example</div>
        <p className="release-line"><IconCircleCheck aria-hidden="true" /> Published from <code>7f3c2a1</code></p>
      </TabsContent>
    </Tabs>
  );
}
