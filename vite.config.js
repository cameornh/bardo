import {testPagesPlugin} from './tools/asset-studio/test-pages.mjs';
import {studioLibraryPlugin} from './tools/asset-studio/local-library.mjs';
import {defineConfig} from 'vite';

export default defineConfig({plugins:[testPagesPlugin(),studioLibraryPlugin()],worker:{format:'es'}});
