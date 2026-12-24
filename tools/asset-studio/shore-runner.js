import {channel} from './shore-wake.js';
self.onmessage=({data})=>self.postMessage(channel(data));
