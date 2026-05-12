import { GoogleGenAI, Type, Schema } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  unit: string;
  quantity: number;
}

const inventorySchema: Schema = {
  type: Type.ARRAY,
  description: "List of extracted inventory items",
  items: {
    type: Type.OBJECT,
    properties: {
      name: {
        type: Type.STRING,
        description: "Correct English Item Name from the stock list (e.g. Onion Large, Flour, Cooking Oil, Red Onion)",
      },
      category: {
        type: Type.STRING,
        description: "Category of the item (e.g., Vegetables, Meat, Spices, Dairy, Dry Goods, Liquids)",
      },
      unit: {
        type: Type.STRING,
        description: "Unit of measurement (e.g., KG, Bags, Liters, Packets, pcs).",
      },
      quantity: {
        type: Type.NUMBER,
        description: "Quantity of the item (number)",
      },
    },
    required: ["name", "category", "unit", "quantity"],
  },
};

export async function extractInventory(text: string): Promise<Omit<InventoryItem, 'id'>[]> {
  if (!text.trim()) return [];

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text }] }],
      config: {
        systemInstruction: "You are a professional Sous-Chef assistant. The user (a Head Chef) will say kitchen ingredients and quantities in Sinhala. Your job is to extract them and map them to standard kitchen inventory terms (e.g., \"ළූණු\" to \"Onion\", \"පිටි\" to \"Flour\", \"තෙල්\" to \"Cooking Oil\"). \nUnit Intelligence: Recognize kitchen units like: 'කිලෝ' -> KG, 'මලු' -> Bags, 'ලීටර්' -> Liters, 'පැකට්' -> Packets. \nSmart Correction: If the Chef says something like 'ලොකු ළූණු මලු 5යි', you should extract name: 'Onion Large', quantity: 5, unit: 'Bags'. \nCategorize each item correctly. Return the result adhering strictly to the JSON schema. Ensure quantity is always a number.",
        responseMimeType: "application/json",
        responseSchema: inventorySchema,
        temperature: 0.1,
      },
    });

    if (response.text) {
       return JSON.parse(response.text) as Omit<InventoryItem, 'id'>[];
    }
    return [];
  } catch (error) {
    console.error("Gemini extraction error:", error);
    throw error;
  }
}
