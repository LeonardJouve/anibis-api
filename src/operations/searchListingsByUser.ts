// Verbatim captured GraphQL document for SearchListingsByUser (reverse-engineered, do not edit).
import type { Operation } from "../core/graphql";

export const searchListingsByUser: Operation = {
  name: "SearchListingsByUser",
  id: "54989f8256276a75e735137a8622f18db517ad2450cd7b6712d4cf024f26096c",
  rootField: "publicAccountInfo",
  document:
    "query SearchListingsByUser($publicAccountID: PublicAccountID!, $sort: ListingSortMode!, $direction: SortDirection!, $offset: Int = 0 , $size: Int = 30 , $imageHeight: Int, $language: Language!) { publicAccountInfo(publicAccountID: $publicAccountID) { listings(sort: $sort, direction: $direction, offset: $offset, size: $size) { __typename ...PublicListingResultFields } } }  fragment listingFields on Listing { listingID localization(language: $language) { title translationStatus } address formattedPrice primaryCategory { categoryID label } images(first: 50) { rendition(height: $imageHeight) { src } } timestamp postcodeInformation { canton { name shortName circularIcon { src(format: SVG) } } locationName postcode } highlighted thumbnail { rendition { src } } sellerInfo { publicAccountID alias logo { rendition { src } } subscriptionInfo { subscriptionBadge { src } } } source { id label isNative } language }  fragment PublicListingResultFields on PublicAccountListings { totalCount listings { __typename ...listingFields } }",
};
