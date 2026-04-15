import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

export interface RecognizedTransaction {
  amount: number;
  type: 'income' | 'expense';
  categoryName: string;
  note: string;
  date?: string; // ISO string
}

export async function recognizeTransaction(text: string): Promise<RecognizedTransaction | null> {
  try {
    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: `识别以下记账文本，提取金额、收支类型（收入或支出）、分类（如餐饮、交通、工资等）和备注。
注意：
1. 备注（note）中绝对不能包含已经提取出的金额数字。
2. 分类名称（categoryName）要简洁，不要包含金额。
3. 如果备注和分类名称重复，备注可以为空。
文本: "${text}"
当前时间: ${new Date().toISOString()}`,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            amount: { type: Type.NUMBER, description: "金额" },
            type: { type: Type.STRING, enum: ["income", "expense"], description: "收支类型" },
            categoryName: { type: Type.STRING, description: "分类名称" },
            note: { type: Type.STRING, description: "备注" },
            date: { type: Type.STRING, description: "日期 (ISO格式)" }
          },
          required: ["amount", "type", "categoryName"]
        }
      }
    });

    const result = JSON.parse(response.text || "{}");
    return result as RecognizedTransaction;
  } catch (error) {
    console.error("Gemini recognition error:", error);
    return null;
  }
}
