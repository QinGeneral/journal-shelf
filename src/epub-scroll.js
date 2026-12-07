import ContinuousViewManager from "epubjs/src/managers/continuous/index.js";

export default class VerticalReader extends ContinuousViewManager {
  currentLocation() {
    if (this.settings.axis !== "vertical" || this.layout?.name !== "reflowable") return super.currentLocation();
    // Reporting progress during a swipe must not reformat every live iframe.
    this.location = this.scrolledLocation();
    return this.location;
  }

  createView(section, forceRight) {
    const view = super.createView(section, forceRight);
    view.on("resized", ({ height, heightDelta }) => {
      if (this.settings.axis !== "vertical" || !heightDelta || !view.element.nextElementSibling) return;
      const previousBottom = view.element.getBoundingClientRect().top + height - heightDelta;
      if (previousBottom <= this.container.getBoundingClientRect().top + 1) {
        this.scrollBy(0, heightDelta, true);
      }
    });
    return view;
  }

  counter(bounds) {
    // The stock handler compensates for every resize of a once-prepended view,
    // even after the reader has scrolled into it or above it.
    if (this.settings.axis !== "vertical") super.counter(bounds);
  }

  resize(width, height, cfi) {
    // Safari's browser bars change the viewport height during a swipe. In a
    // reflowable vertical book only a width change requires rebuilding text.
    if (this._stageSize && this.settings.axis === "vertical" && this.layout?.name === "reflowable") {
      const size = this.stage.size(width, height);
      if (size.width === this._stageSize.width) {
        if (size.height !== this._stageSize.height) {
          this._stageSize = size;
          this._bounds = this.bounds();
          this.layout.calculate(size.width, size.height);
          this.viewSettings.height = size.height;
          this.q.enqueue(() => this.check());
        }
        return;
      }
    }
    super.resize(width, height, cfi);
  }
}
