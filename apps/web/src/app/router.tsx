import type { ComponentType } from 'react';
import { createBrowserRouter } from 'react-router';
import { ErrorScreen } from './error-screen';
import { NotFound } from './not-found';
import { Root, Shell } from './root';

/** Loads a page's code only when it is first opened. */
function page(load: () => Promise<{ default: ComponentType }>) {
  return async () => ({ Component: (await load()).default });
}

export const router = createBrowserRouter([
  {
    Component: Root,
    ErrorBoundary: ErrorScreen,
    HydrateFallback: () => null,
    children: [
      {
        path: '/projects/:projectId',
        lazy: page(() => import('../features/editor/editor-page')),
        ErrorBoundary: ErrorScreen,
      },
      {
        Component: Shell,
        children: [
          {
            ErrorBoundary: ErrorScreen,
            children: [
              { index: true, lazy: page(() => import('../features/home/home-page')) },
              { path: '/videos', lazy: page(() => import('../features/renders/videos-page')) },
              {
                path: '/library/:section?',
                lazy: page(() => import('../features/library/library-page')),
              },
              {
                path: '/settings/:section?',
                lazy: page(() => import('../features/settings/settings-page')),
              },
              { path: '*', Component: NotFound },
            ],
          },
        ],
      },
    ],
  },
]);
