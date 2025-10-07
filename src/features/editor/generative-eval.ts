import { GoogleGenAI, Type, type Content } from "@google/genai";
import { OpenAI } from "openai";
import { Observable } from "rxjs";

export interface EvalParams {
  arguments: string[];
  context: string;
  multiple?: boolean;
  apiKey: string;
}

export function evalGemini$(params: EvalParams): Observable<string[]> {
  return new Observable<string[]>((subscriber) => {
    const ai = new GoogleGenAI({
      apiKey: params.apiKey,
    });

    (async () => {
      try {
        const model = "gemini-2.5-flash-lite";
        const system = `
You are a creative equation computer. Infer the output based on user provided equation.

Syntax 1, the output should be the combined concept from the arguments:
[apple] + [water] => []
Output: "apple juice"

Syntax 2, the output should apply the operant to process the inputs:
[apple] + [water] =ferment=> 
Output: "apple cider"

Syntax 3, decompose the input into parts:
[apple cider] => [...]
Output: ["apple", "water", "heating"]

${params.multiple ? "Provide multiple inferred outputs as an array." : "Provide the inferred output."}
The output should be as concise as the input. Do NOT include brackets
`;

        const prompt = `
Equation: ${params.context}
Input: ${params.arguments.join(", ")}`;

        const responseSchema = params.multiple
          ? {
              type: Type.OBJECT,
              properties: {
                outputs: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.STRING,
                  },
                },
              },
              propertyOrdering: ["outputs"],
            }
          : {
              type: Type.OBJECT,
              properties: {
                output: {
                  type: Type.STRING,
                },
              },
              propertyOrdering: ["output"],
            };

        const response = await ai.models.generateContent({
          model,
          contents: [
            {
              role: "model",
              parts: [
                {
                  text: system,
                },
              ],
            } satisfies Content,
            { role: "user", parts: [{ text: prompt }] } satisfies Content,
          ],
          config: {
            responseMimeType: "application/json",
            responseSchema,
            thinkingConfig: {
              thinkingBudget: 0,
            },
          },
        });

        if (response.text) {
          try {
            const parsed = JSON.parse(response.text);
            if (params.multiple) {
              subscriber.next(parsed.outputs);
            } else {
              subscriber.next([parsed.output]);
            }
          } catch (e) {
            subscriber.error(new Error("Failed to parse model output as JSON."));
          }
        }
        subscriber.complete();
      } catch (error) {
        subscriber.error(error);
      }
    })();

    return () => {
      // No abort controller for non-streaming Gemini requests
    };
  });
}

export function eval$(params: EvalParams): Observable<string[]> {
  return new Observable<string[]>((subscriber) => {
    const abortController = new AbortController();

    const openai = new OpenAI({
      dangerouslyAllowBrowser: true,
      apiKey: params.apiKey,
    });

    (async () => {
      try {
        const system = `Infer the output words based on input. Blend the concepts creatively. The output should be as concise as the input`;
        const prompt = `
Input: ${params.arguments.join(", ")}

${params.multiple ? "Provide multiple inferred outputs as an array." : "Provide the inferred output."}

Respond in this JSON format:
{
  ${params.multiple ? '"outputs": ["string"]' : '"output": "string"'}
}
        `.trim();

        const response = await openai.responses.create(
          {
            model: "gpt-5-mini",
            input: [
              { role: "developer", content: system },
              { role: "user", content: prompt },
            ],
            reasoning: { effort: "minimal" },
            text: { verbosity: "low", format: { type: "json_object" } },
          },
          {
            signal: abortController.signal,
          }
        );

        const content = response.output.find((part) => part.type === "message")?.content.find((item) => item.type === "output_text")?.text;

        if (content) {
          try {
            const parsed = JSON.parse(content);
            if (params.multiple) {
              subscriber.next(parsed.outputs);
            } else {
              subscriber.next([parsed.output]);
            }
          } catch (e) {
            subscriber.error(new Error("Failed to parse model output as JSON."));
          }
        }
        subscriber.complete();
      } catch (error) {
        subscriber.error(error);
      }
    })();

    return () => {
      abortController.abort();
    };
  });
}
