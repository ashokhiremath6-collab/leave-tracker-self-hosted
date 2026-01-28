import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

export async function verifyDolphinSign(imageUrl: string): Promise<{ detected: boolean; confidence: string }> {
  try {
    const response = await openai.chat.completions.create({
      model: "gpt-4o",
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Analyze this image and determine if you can see a sign or text that says "Dolphin" anywhere in the background or visible area of the image. 
              
This is for attendance verification - the employee should be at a location marked with a "Dolphin" sign.

Respond in JSON format only:
{
  "dolphinDetected": true/false,
  "confidence": "high"/"medium"/"low",
  "description": "Brief description of what you see"
}

Be strict - only return true if you can clearly see "Dolphin" text/sign in the image.`
            },
            {
              type: "image_url",
              image_url: { url: imageUrl }
            }
          ]
        }
      ],
      max_tokens: 300,
    });

    const content = response.choices[0]?.message?.content || "";
    
    try {
      const jsonMatch = content.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const result = JSON.parse(jsonMatch[0]);
        return {
          detected: result.dolphinDetected === true,
          confidence: result.confidence || "low"
        };
      }
    } catch (parseError) {
      console.error("Failed to parse AI response:", parseError);
    }

    return { detected: false, confidence: "low" };
  } catch (error) {
    console.error("Error verifying image:", error);
    return { detected: false, confidence: "low" };
  }
}
