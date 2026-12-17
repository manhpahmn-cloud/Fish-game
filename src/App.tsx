/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import './aquarium/config.js';
import './aquarium/ai_service.js';
import './aquarium/ui_audio.js';
import './aquarium/art_engine.js';
import './aquarium/multiplayer.js';
import { mountAquarium, unmountAquarium } from './aquarium/gameplay.js';

export default function App() {
  useEffect(() => {
    mountAquarium();
    return () => {
      unmountAquarium();
    };
  }, []);

  return (
    <>
      <canvas id="aquarium-canvas" />
      <div id="ui-root" />
    </>
  );
}
