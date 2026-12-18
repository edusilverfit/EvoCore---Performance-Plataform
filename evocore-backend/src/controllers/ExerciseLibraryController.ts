import { Request, Response } from "express";
import { ExerciseLibraryService } from "../services/ExerciseLibraryService";

export class ExerciseLibraryController {
  private readonly service = new ExerciseLibraryService();

  list = async (req: Request, res: Response) => {
    const search = typeof req.query.search === "string" ? req.query.search : undefined;
    const data = await this.service.list(search);
    return res.status(200).json({ success: true, data });
  };

  create = async (req: Request, res: Response) => {
    const data = await this.service.create(req.body);
    return res.status(201).json({ success: true, data });
  };

  update = async (req: Request<{ id: string }>, res: Response) => {
    const data = await this.service.update(req.params.id, req.body);
    return res.status(200).json({ success: true, data });
  };

  deactivate = async (req: Request<{ id: string }>, res: Response) => {
    await this.service.deactivate(req.params.id);
    return res.status(204).send();
  };
}
