import {useEffect,useState} from 'react';
import {Bookmark} from 'lucide-react';
export function ProductImage({src,name}:{src:string;name:string}){const [failed,setFailed]=useState(false);useEffect(()=>setFailed(false),[src]);return src&&!failed?<img src={src} alt={name} loading="lazy" referrerPolicy="no-referrer" onError={()=>setFailed(true)}/>:<div className="image-fallback"><Bookmark strokeWidth={1}/><span>{failed?'Image unavailable':'Saved for later'}</span></div>}
