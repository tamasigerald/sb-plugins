# sb-plugins

The language of the Storyblok field plugins that let editors work with a store's Centra catalogue.

## People

**Editor**:
A person who writes content in Storyblok and uses a plugin there.
_Avoid_: User

**Installer**:
The developer or agency that adds a plugin to a Storyblok space, sets its options and deploys the proxy.
_Avoid_: Admin, maintainer

**Space admin**:
A person with the admin role in a Storyblok space, as Storyblok's SDK says. Only they are told about a new version of a plugin. It can be someone other than the **Installer**.

**Store**:
The shop that shows shoppers what its **Editors** chose. It has its own Centra catalogue and at least one Storyblok space.
_Avoid_: Tenant, client

## Catalogue

**Environment**:
Which of a **Store**'s two Centra catalogues a plugin reads: production or QA.
_Avoid_: Stage, mode

**Market**:
A segment of shoppers in Centra that decides which products they can see. It is not a country.
_Avoid_: Country, region

**Selection**:
The items of one type that an **Editor** picked, in their order. In Centra the same word means a shopper's cart, which this project never touches.
_Avoid_: List, choice

**Missing item**:
An item that an **Editor** chose and that Centra no longer returns. It may come back.
_Avoid_: Deleted product, broken reference

**Bundle**:
A product in Centra made of other products, which are grouped in **Sections**.
_Avoid_: Set, kit

**Section**:
A part of a **Bundle** that holds the products a shopper chooses from.
_Avoid_: Group, slot

**Bundle order**:
The sequence an **Editor** gives to the products inside each **Section** of a **Bundle**.
_Avoid_: Order on its own, which in Centra is a purchase

## Texts

**Unsaved texts**:
The whole list of an **Editor**, kept in the story apart from the one that a **Store** reads, because something in it was over a limit.
_Avoid_: Draft, which in Storyblok is a story that isn't published

## Looks

**Look**:
An image linked to the Centra products that appear in it.
_Avoid_: Shop the look, gallery

**Point**:
A place on the image of a **Look** that stands for one or more of its products, in their own order.
_Avoid_: Hotspot, pin, marker

**Unplaced product**:
A product of a **Look** that is in none of its **Points**.
_Avoid_: Pending product
