import type { ImageMetadata } from 'astro';
import reel1 from '../images/social/reel1.jpg';
import post2 from '../images/social/post2.jpg';
import post3 from '../images/social/post3.jpg';
import post4 from '../images/social/post4.jpg';
import post5 from '../images/social/post5.jpg';

export interface InstagramPost {
  id: string;
  url: string;
  image: ImageMetadata;
  alt: string;
  isReel?: boolean;
  caption?: string;
}

export const INSTAGRAM_PROFILE = {
  handle: "@sakrt.in",
  url: "https://www.instagram.com/sakrt.in/",
};

// Recent Instagram feeds for @sakrt.in
export const instagramFeeds: InstagramPost[] = [
  {
    id: "DYW38h0gBwI",
    url: "https://www.instagram.com/reel/DYW38h0gBwI/",
    image: reel1,
    alt: "SAKRT Reel: Replacing single-use plastics with compostable products",
    isReel: true,
    caption: "Together, we can create a sustainable tomorrow by replacing single-use plastics with compostable products.",
  },
  {
    id: "Dgy6HUlAUmd",
    url: "https://www.instagram.com/p/Dgy6HUlAUmd/",
    image: post2,
    alt: "SAKRT Compostable Nursery Bags for sustainable gardening",
    caption: "Grow Healthy. Plant Sustainably! Breathable SAKRT Compostable Nursery Bags.",
  },
  {
    id: "DZUxKG0Cg9G",
    url: "https://www.instagram.com/p/DZUxKG0Cg9G/",
    image: post3,
    alt: "SAKRT Directors at ICAR-CPCRI World Environment Day tree plantation drive",
    caption: "Driving Sustainability Through Action on World Environment Day with ICAR & CPCRI.",
  },
  {
    id: "DgpGtaZASdc",
    url: "https://www.instagram.com/p/DgpGtaZASdc/",
    image: post4,
    alt: "SAKRT Plant-Derived Compostable Water Bottle",
    caption: "Redefining Hydration. Zero Plastic Impact with SAKRT's Plant-Derived Compostable Bottle.",
  },
  {
    id: "DgehYwBAu-F",
    url: "https://www.instagram.com/p/DgehYwBAu-F/",
    image: post5,
    alt: "SAKRT heavy-duty compostable waste solutions and garbage bags",
    caption: "Heavy-duty, leak-proof compostable waste solutions for cleaner spaces and a greener tomorrow.",
  },
];
