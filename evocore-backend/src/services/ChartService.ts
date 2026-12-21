import { ChartJSNodeCanvas } from "chartjs-node-canvas";

export class ChartService {

  private width = 800;
  private height = 400;

  async generateChart(
    title: string,
    labels: string[],
    data: Array<number | null>,
    color = "#2563eb"
  ) {

    const canvas =
      new ChartJSNodeCanvas({
        width: this.width,
        height: this.height
      });

    return canvas.renderToBuffer({
      type: "line",

      data: {
        labels,

        datasets: [
          {
            label: title,
            data,

            borderColor: color,

            backgroundColor: color,

            fill: false,

            tension: 0.2
          }
        ]
      }
    });
  }
}