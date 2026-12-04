import { Request, Response } from "express";
import { ExerciseService } from "../services/ExerciseService";

export class ExerciseController {

  private readonly service =
    new ExerciseService();

  create = async (
    req: Request,
    res: Response
  ) => {

    const exercise =
      await this.service.create(
        req.body
      );

    return res.status(201).json({
      success: true,
      data: exercise
    });
  };

  findByWorkout = async (
    req: Request<{ workoutId: string }>,
    res: Response
  ) => {

    const exercises =
      await this.service.findByWorkout(
        req.params.workoutId
      );

    return res.status(200).json({
      success: true,
      data: exercises
    });
  };

  findById = async (
    req: Request<{ id: string }>,
    res: Response
  ) => {

    const exercise =
      await this.service.findById(
        req.params.id
      );

    return res.status(200).json({
      success: true,
      data: exercise
    });
  };

  update = async (
    req: Request<{ id: string }>,
    res: Response
  ) => {

    const exercise =
      await this.service.update(
        req.params.id,
        req.body
      );

    return res.status(200).json({
      success: true,
      data: exercise
    });
  };

  delete = async (
    req: Request<{ id: string }>,
    res: Response
  ) => {

    await this.service.delete(
      req.params.id
    );

    return res.status(204).send();
  };
}