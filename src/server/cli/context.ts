import { buildContext, formatContextMarkdown } from "../context/builder";

function parseArgs(argv: string[]) {
  const out: Record<string, string | boolean> = {
    type: "edu_proposal",
    release: "TAGIR-METHODOLOGY v0.8",
  };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--preview-mode") {
      out["preview-mode"] = true;
      continue;
    }
    if (arg.startsWith("--")) out[arg.slice(2)] = argv[++i];
  }
  return out;
}

const args = parseArgs(process.argv);
if (!args.task) {
  console.error("Usage: npm run context:build -- --task <text> --type <edu_proposal|meeting_analysis|research|document_synthesis|transcript_analysis> [--release <code>] [--preview-mode]");
  process.exit(1);
}

const packet = await buildContext({
  task: String(args.task),
  task_type: String(args.type || "auto"),
  release_code: String(args.release),
  preview_mode: Boolean(args["preview-mode"]),
});
console.log(formatContextMarkdown(packet));
