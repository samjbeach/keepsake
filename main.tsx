import {createRoot} from 'react-dom/client';
import Home from './app/page';
import {PwaBootstrap} from './components/pwa-bootstrap';
import './app/globals.css';
createRoot(document.getElementById('root')!).render(<><PwaBootstrap/><Home/></>);
