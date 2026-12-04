import { Request, Response } from "express";
import { z } from "zod";
import { getAuthenticatedUserId } from "../utils/get-authenticated-user-id";
import { AiService } from "./ai.service";
import { AiChatService } from "./services/ai-chat.service";

const aiRoleSchema = z.enum(["ADMIN", "INSTRUCTOR"]);

export class AiController {
  private readonly service = new AiService();
  private readonly chatService = new AiChatService();

  listTools = async (req: Request, res: Response) => {
    getAuthenticatedUserId(req);
    const role = aiRoleSchema.parse(req.user?.role);

    return res.status(200).json({
      success: true,
      data: this.service.getAvailableTools(role),
    });
  };

  executeTool = async (
    req: Request<{ toolName: string }>,
    res: Response
  ) => {
    getAuthenticatedUserId(req);
    const role = aiRoleSchema.parse(req.user?.role);
    const result = await this.service.executeTool(
      req.params.toolName,
      req.body?.input,
      role
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  };

  chat = async (req: Request, res: Response) => {
    getAuthenticatedUserId(req);
    const role = aiRoleSchema.parse(req.user?.role);
    const result = await this.chatService.sendMessage(req.body, role);

    return res.status(200).json({
      success: true,
      data: result,
    });
  };
}
