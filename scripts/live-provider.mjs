// Optional local inference check. Supply a local GGUF path, never a provider key.
import { getLlama, LlamaChatSession } from "node-llama-cpp";
import { runConversation, finalAnswer } from "@tensorpass/aiconnect";
import {
  review,
  sample,
  drafting,
  instructions,
  draftChecks,
} from "../src/finance.js";
if (!process.argv[2]) throw Error("Expected a local GGUF model path.");
const llama = await getLlama({ gpu: false, build: "never" });
try {
  const model = await llama.loadModel({ modelPath: process.argv[2] });
  const context = await model.createContext({ contextSize: 2048, threads: 6 });
  const invoice = review(sample());
  for (const mode of ["supplier", "operations"]) {
    const prompt = drafting(invoice, mode).prompt;
    const session = {
      providerId: "llama.cpp",
      model: model.filename,
      chat: async ({ messages }) => {
        const chat = new LlamaChatSession({
          contextSequence: context.getSequence(),
          systemPrompt: messages[0].content,
        });
        try {
          const content = await chat.prompt(messages[1].content, {
            temperature: 0,
            maxTokens: 190,
          });
          return {
            message: { role: "assistant", content },
            finishReason: "stop",
            model: model.filename,
          };
        } finally {
          chat.dispose({ disposeSequence: true });
        }
      },
    };
    const response = await runConversation({
      session,
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: prompt },
      ],
    });
    const text = finalAnswer(response)?.content;
    if (!text) throw Error("No model answer");
    const warnings = draftChecks(text, invoice, mode);
    console.log(mode, text, warnings);
    if (warnings.length) process.exitCode = 1;
  }
} finally {
  await llama.dispose();
}
