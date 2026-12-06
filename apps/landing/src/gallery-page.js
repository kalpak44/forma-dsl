/** Entry for the collection, sharing the landing page's theme and gallery inspector. */
import './styles.css';
import './gallery.css';
import { initSite } from './site.js';
import { initGallery } from './gallery.js';

initSite();
initGallery(document.querySelector('[data-gallery]'));
