import { inject, Injectable, Injector } from "@angular/core";
import { createCustomElement } from "@angular/elements";
import { Router } from "@angular/router";

import { init } from "@flows/js";
import { setupJsComponents } from "@flows/js-components";
import * as components from "@flows/js-components/components";
import * as tourComponents from "@flows/js-components/tour-components";
import * as surveyComponents from "@flows/js-components/survey-components";

// Don't forget to import the CSS styles for Flows components
// You might need to define .css files as modules, see `css.d.ts` in angular/src directory for an example.
import "@flows/js-components/index.css";

import { Banner as AngularBanner } from "./banner/banner";
import { TourBanner as AngularTourBanner } from "./tour-banner/tour-banner";

@Injectable({
  providedIn: "root",
})
export class FlowsService {
  private router = inject(Router);

  init(injector: Injector) {
    init({
      organizationId: "YOUR_ORGANIZATION_ID",
      userId: "YOUR_USER_ID",
      environment: "production",
      htmlAllowlist: "default",
      onNavigate: (href, event) => {
        event.preventDefault();

        this.router.navigateByUrl(href);
      },
    });

    const Banner = createCustomElement(AngularBanner, { injector });
    const TourBanner = createCustomElement(AngularTourBanner, { injector });

    setupJsComponents({
      components: {
        ...components,
        // Example of custom "Banner" component
        Banner,
      },
      tourComponents: {
        ...tourComponents,
        // Example of custom "Banner" component for tours
        Banner: TourBanner,
      },
      surveyComponents: {
        ...surveyComponents,
      },
    });
  }
}
