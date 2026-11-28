// src/data/tours.js
import {
  FiSun,
  FiShield,
  FiCheckCircle,
  FiUsers,
  FiDroplet,
} from "react-icons/fi";
import { IoShirtOutline } from "react-icons/io5";
import { PiPants } from "react-icons/pi";

export const TOURS = {
  1: {
    id: 1,
    name: "Night Walk Tour",
    duration: "2 hours",
    price: 45,
    oldPrice: 55,
    currency: "$",
    per: "/ person",
    images: [
      "/tours/AgalychnisCallidryas.webp",
    ],
    about: [
      "Guided night walk designed to observe wildlife that only appears after dark.",
      "Includes an experienced guide and a safe walk along natural forest trails.",
    ],
    routes: [
      "Tropical forest trails with observation stops along the way.",
      "Relaxed pace with explanations about local flora and fauna.",
    ],
    highlights: [
      "Bilingual guide",
      "Flashlight included",
      "Wildlife observation",
    ],
    recommendations: [
      {
        icon: FiSun,
        title: "Sun protection",
        text: "In case you arrive early.",
      },
      {
        icon: FiShield,
        title: "Insect repellent",
        text: "Highly recommended.",
      },
      {
        icon: FiCheckCircle,
        title: "Closed-toe shoes",
        text: "For a comfortable walk.",
      },
      {
        icon: FiUsers,
        title: "Comfortable clothing",
        text: "Lightweight, but covering.",
      },
      {
        icon: FiDroplet,
        title: "Optional",
        text: "Water and a light rain jacket.",
      },
    ],
  },

  2: {
    id: 2,
    name: "Horseback Riding Tour",
    capacity: 16,
    duration: "2 hours",
    price: 50, // adultos (13+)
    childPrice: 35, // niños 4–12 años
    // bebés (<4) gratis: van montados con un adulto
    oldPrice: null,
    currency: "$",
    per: "/ person",
    // Fotos mezcladas (las del equipo y las de clientes); en el teléfono
    // se ven todas en el mismo orden.
    images: [
      { src: "/booking/horse/image7.webp" },
      { src: "/photos/img-3309.webp" },
      { src: "/booking/horse/image12.webp" },
      { src: "/photos/img-9819.webp" },
      { src: "/photos/sloth-3655.webp" },
      { src: "/booking/horse/image10.webp" },
      { src: "/photos/img-2908.webp" },
      { src: "/photos/img-8551.webp" },
      { src: "/booking/horse/image8.webp" },
      { src: "/photos/img-9966.webp" },
      { src: "/photos/img-0080.webp" },
      { src: "/booking/horse/image9.webp" },
      { src: "/photos/img-3339.webp" },
      { src: "/photos/img-7439.webp" },
      { src: "/booking/horse/image11.webp" },
      { src: "/photos/img-8923.webp" },
      { src: "/photos/img-3857.webp" },
      { src: "/booking/horse/image1.webp" },
      { src: "/photos/img-9791.webp" },
      { src: "/photos/sloth-2314.webp" },
      { src: "/booking/horse/image13.webp" },
      { src: "/photos/img-8604.webp" },
      { src: "/photos/img-3843.webp" },
      { src: "/booking/horse/image2.webp" },
      { src: "/photos/img-9968.webp" },
      { src: "/photos/img-8982.webp" },
      { src: "/booking/horse/image3.webp" },
      { src: "/photos/img-9979.webp" },
      { src: "/photos/img-3886.webp" },
      { src: "/booking/horse/image6.webp" },
      { src: "/photos/img-5306.webp" },
      { src: "/photos/img-3847.webp" },
      { src: "/photos/img-0029.webp" },
      { src: "/photos/img-9801.webp" },
    ],
    about: [
      "This horseback riding tour lasts approximately two hours, although the exact duration may vary depending on the pace of the group and the time spent enjoying the ride, taking breaks, and appreciating the surrounding natural beauty.",
      "Before the tour begins, we offer a light snack with fresh fruit or local treats, as well as tastings of natural juices or local liqueurs, depending on availability. During the ride, we make stops to enjoy the scenery, get comfortable with the horses, or relax near the rivers.",
    ],
    routes: [
      "The tour follows several types of trails, ranging from wide gravel paths to narrower forest trails surrounded by nature. We also pass through local farms where you may see wildlife and agricultural areas.",
      "We offer multiple route options depending on weather conditions and our recommendations. Some routes are very relaxed, while others include muddier sections for those looking for a bit of adventure. When conditions allow, there may be opportunities to cross rivers and explore additional trails.",
    ],
    highlights: [
      "Peaceful routes",
      "Lush forest scenery",
      "River crossings (weather permitting)",
    ],
    recommendations: [
      {
        icon: FiSun,
        title: "Sun protection",
        text: "Sunscreen and a hat if you wish.",
      },
      {
        icon: FiShield,
        title: "Insect repellent",
        text: "Especially useful in forested areas.",
      },
      {
        icon: FiCheckCircle,
        title: "Closed-toe shoes",
        text: "Hiking shoes or boots for added safety.",
      },
      {
        icon: PiPants ,
        title: "Long pants recommended",
        text: "Jeans or leggings for better comfort.",
      },
      {
        icon: FiDroplet,
        title: "Water bottle",
        text: "Bring water to stay hydrated during the tour.",
      },
      {
        icon: IoShirtOutline ,
        title: "Extra change of clothes",
        text: "Recommended for rain or river crossings.",
      },
    ],
  },
};
